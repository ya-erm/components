import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetBucketLifecycleConfigurationCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketLifecycleConfigurationCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { listObjects, TRASH_PREFIX } from "./storage.mjs";

const DAY = 24 * 60 * 60 * 1000;
const RULE_ID = "components-attachment-trash";
const FILE_KEY = /^users\/([^/]+)\/files\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
const status = (error) => error.$metadata?.httpStatusCode;

async function lifecycleRules(s3, Bucket) {
  try {
    return (await s3.send(new GetBucketLifecycleConfigurationCommand({ Bucket }))).Rules ?? [];
  } catch (error) {
    if (error.name === "NoSuchLifecycleConfiguration") return [];
    throw error;
  }
}

function trashRuleMatches(rules) {
  return rules.some((rule) => rule.ID === RULE_ID && rule.Status === "Enabled" &&
    (rule.Filter ? rule.Filter.Prefix === TRASH_PREFIX && Object.keys(rule.Filter).length === 1 : rule.Prefix === TRASH_PREFIX) &&
    rule.Expiration?.Days === 7);
}

export async function configureTrashLifecycle(s3, Bucket, { apply = false } = {}) {
  const rules = await lifecycleRules(s3, Bucket);
  if (trashRuleMatches(rules) || !apply) return trashRuleMatches(rules);
  await s3.send(new PutBucketLifecycleConfigurationCommand({
    Bucket,
    LifecycleConfiguration: { Rules: [
      ...rules.filter(({ ID }) => ID !== RULE_ID),
      { ID: RULE_ID, Status: "Enabled", Filter: { Prefix: TRASH_PREFIX }, Expiration: { Days: 7 } },
    ] },
  }));
  if (!trashRuleMatches(await lifecycleRules(s3, Bucket))) throw new Error("Не подтверждено правило хранения корзины 7 дней");
  return true;
}

async function readCatalog(s3, Bucket, Key, IfMatch) {
  const response = await s3.send(new GetObjectCommand({ Bucket, Key, IfMatch }));
  const raw = JSON.parse(await response.Body.transformToString());
  const catalog = Array.isArray(raw) ? { version: 2, items: raw } : raw;
  if (catalog?.version !== 2 || !Array.isArray(catalog.items) ||
      !Array.isArray(catalog.projects ?? []) || !Array.isArray(catalog.trashedAttachmentIds ?? []) || !response.ETag) {
    throw new Error(`Неподдерживаемый каталог: ${Key}`);
  }
  const referenced = new Set();
  for (const entry of [...catalog.items.map((item) => item?.data), ...(catalog.projects ?? [])]) {
    if (!entry || !Array.isArray(entry.attachments ?? [])) throw new Error(`Некорректные вложения: ${Key}`);
    for (const attachment of entry.attachments ?? []) {
      if (typeof attachment?.id !== "string") throw new Error(`Некорректный ID вложения: ${Key}`);
      referenced.add(attachment.id);
    }
  }
  const trashedIds = new Set(catalog.trashedAttachmentIds ?? []);
  if ([...trashedIds].some((id) => typeof id !== "string")) throw new Error(`Некорректные записи корзины: ${Key}`);
  return { catalog, referenced, trashedIds, etag: response.ETag };
}

async function writeTrashIds(s3, Bucket, Key, { catalog, etag, trashedIds }) {
  await s3.send(new PutObjectCommand({
    Bucket, Key, IfMatch: etag,
    ContentType: "application/json; charset=utf-8",
    Body: JSON.stringify({ ...catalog, trashedAttachmentIds: [...trashedIds] }),
  }));
}

async function copyVerified(s3, Bucket, source, Key, etag, size) {
  const result = await s3.send(new CopyObjectCommand({
    Bucket, Key,
    CopySource: [Bucket, ...source.split("/")].map(encodeURIComponent).join("/"),
    CopySourceIfMatch: etag,
  }));
  const copy = await s3.send(new HeadObjectCommand({ Bucket, Key }));
  if (result.CopyObjectResult?.ETag !== etag || copy.ETag !== etag || copy.ContentLength !== size)
    throw new Error(`Копия вложения не прошла проверку: ${Key}`);
}

export async function sweepAttachmentTrash(s3, Bucket, {
  apply = false,
  before = Date.now() - DAY,
  owner,
} = {}) {
  if (apply && !await configureTrashLifecycle(s3, Bucket)) throw new Error("В бакете отсутствует правило хранения корзины 7 дней");
  const objects = await listObjects(s3, Bucket);
  const byKey = new Map(objects.map((object) => [object.key, object]));
  const byOwner = new Map();
  for (const object of objects) {
    const match = FILE_KEY.exec(object.key);
    if (!match || (owner && match[1] !== owner) || !(Date.parse(object.modified) < before)) continue;
    const [, ownerId, id] = match;
    if (!byOwner.has(ownerId)) byOwner.set(ownerId, []);
    byOwner.get(ownerId).push({ ...object, id });
  }

  const result = { files: [], skippedCatalogs: [] };
  for (const [ownerId, files] of byOwner) {
    const catalogKey = `users/${ownerId}/catalog.json`;
    const listed = byKey.get(catalogKey);
    if (!listed) { result.skippedCatalogs.push(catalogKey); continue; }
    try {
      const state = await readCatalog(s3, Bucket, catalogKey, listed.etag);
      const unreferenced = files.filter(({ id }) => !state.referenced.has(id));
      if (apply && unreferenced.some(({ id }) => !state.trashedIds.has(id))) {
        // The application uses the same catalog ETag and rejects references to claimed IDs.
        for (const { id } of unreferenced) state.trashedIds.add(id);
        await writeTrashIds(s3, Bucket, catalogKey, state);
      }
      for (const { key, etag, size } of unreferenced) {
        if (apply) {
          await copyVerified(s3, Bucket, key, TRASH_PREFIX + key, etag, size);
          await s3.send(new DeleteObjectCommand({ Bucket, Key: key, IfMatch: etag }));
        }
        result.files.push({ key, size });
      }
    } catch (error) {
      if (![409, 412].includes(status(error))) throw error;
      result.skippedCatalogs.push(catalogKey);
    }
  }
  return result;
}

export async function restoreAttachmentFromTrash(s3, Bucket, key) {
  const match = FILE_KEY.exec(key);
  if (!match) throw new Error("Нужен ключ users/<owner>/files/<id>");
  const [, ownerId, id] = match;
  const catalogKey = `users/${ownerId}/catalog.json`;
  const source = TRASH_PREFIX + key;
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = await readCatalog(s3, Bucket, catalogKey);
    if (!state.trashedIds.has(id)) throw new Error("Файл не помечен как перемещённый в корзину");
    const object = await s3.send(new HeadObjectCommand({ Bucket, Key: source }));
    await copyVerified(s3, Bucket, source, key, object.ETag, object.ContentLength);
    state.trashedIds.delete(id);
    try {
      await writeTrashIds(s3, Bucket, catalogKey, state);
      return;
    } catch (error) {
      if (![409, 412].includes(status(error))) throw error;
    }
  }
  throw new Error("Каталог изменился при восстановлении. Повторите команду");
}
