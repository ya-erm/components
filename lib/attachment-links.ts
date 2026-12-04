import type { Attachment } from "./schema";

function mimeType(value: string) {
  return value.split(";", 1)[0].trim().toLowerCase();
}

export function isPdfAttachment({ name, contentType }: Pick<Attachment, "name" | "contentType">) {
  return /\.pdf$/i.test(name) || mimeType(contentType) === "application/pdf";
}

export function isHtmlAttachment({ name, contentType }: Pick<Attachment, "name" | "contentType">) {
  return /\.html?$/i.test(name) || mimeType(contentType) === "text/html";
}

export function splitAttachmentName(name: string) {
  const suffix = name.match(/(?:\.webcad\.json|\.[^.]+)$/i)?.[0] ?? "";
  return suffix && suffix.length < name.length
    ? { base: name.slice(0, -suffix.length), suffix }
    : { base: name, suffix: "" };
}

export function attachmentUrl(file: Pick<Attachment, "id"> & { name?: string }, preview?: "pdf" | "html") {
  const params = new URLSearchParams();
  if (file.name) params.set("name", file.name);
  if (preview === "pdf") params.set("preview", preview);
  const path = preview === "html" ? `/files/${file.id}/preview` : `/api/files/${file.id}`;
  return params.size ? `${path}?${params}` : path;
}
