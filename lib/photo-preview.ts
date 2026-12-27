export const PHOTO_PREFIX = "public/images/";
export const PREVIEW_SIZE = 288;

export function previewKey(key: string) {
  // Старые фотографии после конвертации в WebP лежат во вложенном каталоге.
  if (!/^public\/images\/[\w-]+\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(key)) return null;
  return `${key}.${PREVIEW_SIZE}.webp`;
}

export function previewUrl(original: string, storage: string | undefined) {
  if (!storage) return original;
  const base = storage.replace(/\/$/, "") + "/";
  if (!original.startsWith(base)) return original;
  const key = previewKey(original.slice(base.length));
  return key ? base + key : original;
}
