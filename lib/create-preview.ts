import sharp from "sharp";
import { PREVIEW_SIZE } from "./photo-preview";

export async function createPreview(buffer: Buffer) {
  const image = sharp(buffer, { limitInputPixels: 50_000_000, pages: 1 });
  const { format } = await image.metadata();
  if (!["jpeg", "png", "webp", "gif", "heif"].includes(format ?? ""))
    throw new Error("Unsupported photo format");
  return image.autoOrient()
    .resize(PREVIEW_SIZE, PREVIEW_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}
