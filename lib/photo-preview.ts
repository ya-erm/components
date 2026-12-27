export const PHOTO_PREFIX = "public/images/";
export const PREVIEW_SIZE = 288;

// Старый импорт сохранял адреса CDN вместо копий фото. Учитываем только
// публичные пути без параметров, чтобы не сохранять подписанные URL.
export function legacyAliKey(url: string) {
  if (!/^https:\/\/ae-pic-a1\.aliexpress-media\.com\/[\w/-]+\/[\w.-]{1,180}\.(?:jpe?g|png|webp)$/i.test(url)
      || url.length > 512) return null;
  const id = btoa(url).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return `${PHOTO_PREFIX}legacy-ali/${id}.webp`;
}

export function previewKey(key: string) {
  // Старые фотографии после конвертации в WebP лежат во вложенном каталоге.
  if (!/^public\/images\/[\w-]+\/(?:[\w-]+\/)*[\w-]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(key)) return null;
  return `${key}.${PREVIEW_SIZE}.webp`;
}

export function previewUrl(original: string, storage: string | undefined) {
  if (!storage) return original;
  const base = storage.replace(/\/$/, "") + "/";
  const source = original.startsWith(base) ? original.slice(base.length) : legacyAliKey(original);
  const key = source && previewKey(source);
  return key ? base + key : original;
}
