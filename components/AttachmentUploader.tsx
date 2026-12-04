"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { type Attachment, MAX_ATTACHMENTS, MAX_ATTACHMENT_SIZE } from "@/lib/schema";
import type { ComponentDTO } from "@/lib/components-repo";
import { changeAttachment, mergeAttachmentDraft, mergeReorderedAttachments, reorderAttachments } from "@/lib/attachment-actions";
import { attachmentUrl, isHtmlAttachment, isPdfAttachment, splitAttachmentName } from "@/lib/attachment-links";
import { webcadFormat } from "@/lib/webcad-preview";
import { SortableList } from "./SortableList";
import { Button } from "./ui/Button";
import { disclosureHeadingClass, Input, Label } from "./ui/Field";
import { AttachmentSectionHeader, attachmentSectionClass } from "./AttachmentSectionHeader";
import { WebcadModelViewer } from "./WebcadPreview";
import { DownloadIcon, attachmentActionClass } from "./AttachmentDownload";

const bytesPerKilobyte = 1024;
const bytesPerMegabyte = bytesPerKilobyte ** 2;
const filenameClass = "max-w-full break-words text-left text-[var(--color-accent)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]";
const actionItemClass = "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-[var(--color-surface-2)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-50";

function formatAttachmentSize(bytes: number) {
  if (bytes > bytesPerMegabyte) {
    const megabytes = Math.ceil(bytes * 10 / bytesPerMegabyte) / 10;
    return `${megabytes.toFixed(1)}\u00a0МБ`;
  }
  return `${Math.ceil(bytes / bytesPerKilobyte)}\u00a0КБ`;
}

function AttachmentActionsMenu({ file, busy, onRename, onRemove }: {
  file: Attachment;
  busy: boolean;
  onRename: () => void;
  onRemove: () => void;
}) {
  const [placement, setPlacement] = useState<"above" | "below">();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const download = useRef<HTMLAnchorElement>(null);
  const menuId = useId();
  const open = placement !== undefined;

  useEffect(() => {
    if (!open) return;
    download.current?.focus({ preventScroll: true });
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setPlacement(undefined);
    }
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  function close() {
    setPlacement(undefined);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div ref={root} className="relative shrink-0" onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setPlacement(undefined);
    }} onKeyDown={(event) => {
      if (!open || event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
      <button ref={trigger} type="button" className={attachmentActionClass}
        aria-label={`Действия с файлом: ${file.name}`} title="Действия с файлом" aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          if (open) {
            close();
            return;
          }
          const { top, bottom } = event.currentTarget.getBoundingClientRect();
          const availableBelow = document.documentElement.clientHeight - bottom;
          setPlacement(availableBelow < 144 && top > availableBelow ? "above" : "below");
        }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-[18px]">
          <path d="M10 3h4v4h-4zM10 10h4v4h-4zM10 17h4v4h-4z" />
        </svg>
      </button>
      {open ? (
        <div id={menuId} role="group" aria-label={`Действия с файлом: ${file.name}`}
          className={`absolute right-0 z-30 w-44 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 shadow-lg ${placement === "above" ? "bottom-full mb-1" : "top-full mt-1"}`}>
          <a ref={download} href={attachmentUrl(file)} className={actionItemClass} onClick={close}>
            <DownloadIcon className="size-[18px] shrink-0" />
            Скачать
          </a>
          <button type="button" disabled={busy} className={actionItemClass} onClick={() => { close(); onRename(); }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-[18px] shrink-0">
              <path d="m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z" />
            </svg>
            Переименовать
          </button>
          <button type="button" disabled={busy} className={`${actionItemClass} text-red-500 hover:text-red-600`} onClick={() => { close(); onRemove(); }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-[18px] shrink-0">
              <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
            </svg>
            Удалить
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RenameAttachmentDialog({ file, onRename, onClose }: {
  file: Attachment;
  onRename: (file: Attachment) => Promise<void>;
  onClose: () => void;
}) {
  const { base, suffix } = splitAttachmentName(file.name);
  const [name, setName] = useState(base);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();
  const errorId = useId();
  const editedBase = name.trim();

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    input.current?.select();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving || !editedBase || editedBase === base) return;
    if (editedBase === "." || editedBase === ".." || /[\x00-\x1f\x7f\\/]/.test(editedBase) || editedBase.length + suffix.length > 255) {
      setError("Введите допустимое имя файла без косых черт и управляющих символов.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onRename({ ...file, name: editedBase + suffix });
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось переименовать файл.");
      setSaving(false);
    }
  }

  return createPortal(
    <dialog ref={dialog} aria-labelledby={titleId}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5 text-[var(--color-fg)] shadow-xl backdrop:bg-black/50"
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); if (!saving) onClose(); }}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <h2 id={titleId} className="text-base font-semibold">Переименовать файл</h2>
        <div>
          <Label htmlFor={inputId}>Имя файла</Label>
          <div className="flex items-center gap-2">
            <Input ref={input} id={inputId} value={name} onChange={(event) => { setName(event.target.value); setError(""); }}
              required maxLength={255 - suffix.length} disabled={saving} className="min-w-0 flex-1"
              aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} />
            {suffix ? <span title={suffix} className="max-w-[40%] shrink-0 truncate text-sm text-[var(--color-muted)]">{suffix}</span> : null}
          </div>
          {error ? <p id={errorId} role="alert" className="mt-2 text-sm text-red-500">{error}</p> : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Отмена</Button>
          <Button type="submit" disabled={saving || !editedBase || editedBase === base}>{saving ? "Сохраняем…" : "Переименовать"}</Button>
        </div>
      </form>
    </dialog>, document.body,
  );
}

export function AttachmentUploader({ value, savedValue = [], componentId, onPersisted, persistRename, onChange, onUploadingChange, label = "Файлы компонента" }: {
  value: Attachment[];
  savedValue?: Attachment[];
  componentId?: string;
  onPersisted?: (item: ComponentDTO) => void;
  persistRename?: (file: Attachment) => Promise<void>;
  onChange: (files: Attachment[]) => void;
  onUploadingChange: (uploading: boolean) => void;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [previewModelId, setPreviewModelId] = useState<string>();
  const [renaming, setRenaming] = useState<Attachment>();
  const busy = useRef(false);
  const [undo, setUndo] = useState<{ file: Attachment; index: number; persisted: boolean }[]>([]);

  async function rename(file: Attachment) {
    if (busy.current) throw new Error("Дождитесь сохранения файлов.");
    setError("");
    const renamed = value.map((entry) => entry.id === file.id ? { ...entry, name: file.name } : entry);
    if ((!componentId && !persistRename) || !savedValue.some((entry) => entry.id === file.id)) {
      onChange(renamed);
      return;
    }
    busy.current = true;
    setUploading(true);
    onUploadingChange(true);
    try {
      if (componentId) {
        const { item } = await changeAttachment(componentId, file, "rename");
        onChange(mergeAttachmentDraft(value, savedValue, item.data.attachments ?? []));
        onPersisted?.(item);
      } else if (persistRename) {
        await persistRename(file);
        onChange(renamed);
      }
    } finally {
      busy.current = false;
      setUploading(false);
      onUploadingChange(false);
    }
  }

  async function reorder(next: Attachment[]) {
    if (busy.current) return;
    busy.current = true;
    setUploading(true);
    onUploadingChange(true);
    setError("");
    onChange(next);
    try {
      if (componentId) {
        const item = await reorderAttachments(componentId, next.map((file) => file.id));
        onChange(mergeReorderedAttachments(next, savedValue, item.data.attachments ?? []));
        onPersisted?.(item);
      }
    } catch (error) {
      onChange(value);
      setError(error instanceof Error ? error.message : "Не удалось сохранить порядок файлов.");
    } finally {
      busy.current = false;
      setUploading(false);
      onUploadingChange(false);
    }
  }

  async function remove(file: Attachment) {
    if (busy.current) return;
    busy.current = true;
    setUploading(true);
    onUploadingChange(true);
    setError("");
    const index = value.findIndex((entry) => entry.id === file.id);
    try {
      let persisted = false;
      let position = index;
      if (componentId) {
        const result = await changeAttachment(componentId, file, "remove", index);
        persisted = result.changed || savedValue.some((entry) => entry.id === file.id);
        position = result.index;
        onChange(mergeAttachmentDraft(value, savedValue, result.item.data.attachments ?? [], file.id));
        onPersisted?.(result.item);
      } else onChange(value.filter((entry) => entry.id !== file.id));
      setUndo((entries) => [...entries, { file, index: position, persisted }]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось удалить файл.");
    } finally {
      busy.current = false;
      setUploading(false);
      onUploadingChange(false);
    }
  }

  async function restore() {
    const entry = undo.at(-1);
    if (!entry || busy.current) return;
    busy.current = true;
    setUploading(true);
    onUploadingChange(true);
    setError("");
    try {
      if (componentId && entry.persisted) {
        const result = await changeAttachment(componentId, entry.file, "restore", entry.index);
        onChange(mergeAttachmentDraft(value, savedValue, result.item.data.attachments ?? []));
        onPersisted?.(result.item);
      } else if (!value.some((file) => file.id === entry.file.id)) {
        const next = [...value];
        next.splice(Math.min(entry.index, next.length), 0, entry.file);
        onChange(next);
      }
      setUndo((entries) => entries.slice(0, -1));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось восстановить файл.");
    } finally {
      busy.current = false;
      setUploading(false);
      onUploadingChange(false);
    }
  }

  async function upload(files: File[]) {
    if (!files.length || busy.current) return;
    setError("");
    if (files.length + value.length > MAX_ATTACHMENTS) {
      setError(`Не более ${MAX_ATTACHMENTS} файлов на компонент`);
      return;
    }
    if (files.some((file) => file.size === 0 || file.size > MAX_ATTACHMENT_SIZE)) {
      setError("Выберите непустые файлы размером до 20 МБ каждый");
      return;
    }
    busy.current = true;
    setUploading(true);
    onUploadingChange(true);
    const uploaded: Attachment[] = [];
    try {
      for (const file of files) {
        const response = await fetch("/api/files", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type || "application/octet-stream" }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Не удалось загрузить файл");
        const saved = await fetch(result.upload.url, {
          method: "PUT", headers: result.upload.headers, body: file, credentials: "omit",
        });
        if (!saved.ok) throw new Error("Не удалось загрузить файл в хранилище. Повторите попытку.");
        uploaded.push(result.attachment);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Ошибка сети");
    } finally {
      // Успешные загрузки сохраняются и при ошибке следующего файла.
      if (uploaded.length) onChange([...value, ...uploaded]);
      setUploading(false);
      busy.current = false;
      onUploadingChange(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
    <details className="group">
      <summary className={`${attachmentSectionClass} ${disclosureHeadingClass} list-none [&::-webkit-details-marker]:hidden`}>
        <AttachmentSectionHeader files={value} />
      </summary>
      <div className="mt-3 flex flex-col gap-3">
      <input ref={input} type="file" multiple className="sr-only" aria-label="Прикрепить файлы" disabled={uploading} onChange={(event) => upload(Array.from(event.target.files ?? []))} />
      <SortableList items={value} compact disabled={uploading} label={label} getLabel={(file) => file.name} onReorder={(next) => void reorder(next)}>
        {(file, handle) => {
          const preview = isHtmlAttachment(file) ? "html" : isPdfAttachment(file) ? "pdf" : undefined;
          const previewUrl = preview ? attachmentUrl(file, preview) : undefined;
          const canPreview = previewUrl !== undefined || webcadFormat(file.name) !== null;
          const previewControl = (children: ReactNode, className: string, label: string) => {
            const props = { className, title: "Посмотреть", "aria-label": label };
            return previewUrl
              ? <a href={previewUrl} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>
              : <button type="button" onClick={() => setPreviewModelId(file.id)} {...props}>{children}</button>;
          };
          return (
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-0.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] py-2 pr-2 pl-1">
              {handle}
              <div className="min-w-0 text-sm">
                {canPreview
                  ? previewControl(file.name, filenameClass, `Посмотреть: ${file.name}`)
                  : <span className="break-words">{file.name}</span>}{" "}
                <span className="ml-1 text-xs text-[var(--color-muted)]">{formatAttachmentSize(file.size)}</span>
              </div>
              <div className="ml-0.5 flex items-center gap-0.5">
                {canPreview ? previewControl(
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" />
                  </svg>,
                  attachmentActionClass,
                  `Открыть предпросмотр: ${file.name}`,
                ) : null}
                <AttachmentActionsMenu file={file} busy={uploading} onRename={() => setRenaming(file)} onRemove={() => void remove(file)} />
              </div>
            </div>
          );
        }}
      </SortableList>
      <Button type="button" variant="secondary" disabled={uploading || value.length >= MAX_ATTACHMENTS} onClick={() => input.current?.click()}>{uploading ? "Сохраняем…" : "Прикрепить файлы"}</Button>
      </div>
    </details>
    {previewModelId ? <WebcadModelViewer files={value} initialFileId={previewModelId} onClose={() => setPreviewModelId(undefined)} /> : null}
    {renaming ? <RenameAttachmentDialog file={renaming} onRename={rename} onClose={() => setRenaming(undefined)} /> : null}
    {error ? <p role="alert" className="text-sm text-red-500">{error}</p> : null}
    {undo.length ? createPortal(<div className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex justify-end pb-[env(safe-area-inset-bottom)]">
      <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-lg">
        <p role="status" aria-live="polite" className="min-w-0 text-sm">{undo.length > 1 ? `Удалено файлов: ${undo.length}` : "Файл удалён"}<span className="mt-0.5 block max-w-44 truncate text-xs text-[var(--color-muted)]" title={undo.at(-1)?.file.name}>{undo.at(-1)?.file.name}</span></p>
        <Button type="button" variant="ghost" className="px-2 !text-[var(--color-accent)]" disabled={uploading} onClick={() => void restore()}>Отменить</Button>
        <button type="button" aria-label="Закрыть уведомление" className="size-8 shrink-0 rounded-lg text-xl text-[var(--color-muted)] hover:bg-[var(--color-surface-2)]" onClick={() => setUndo([])}>×</button>
      </div>
    </div>, document.body) : null}
    </>
  );
}
