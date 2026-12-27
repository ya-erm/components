import "dotenv/config";
import { GetObjectCommand, paginateListObjectsV2 } from "@aws-sdk/client-s3";
import { client, BUCKET as Bucket, savePreview } from "../lib/s3";
import { PHOTO_PREFIX, previewKey } from "../lib/photo-preview";
import { createPreview } from "../lib/create-preview";
import { MAX_FILE_SIZE } from "../lib/schema";

async function main() {
  const apply = process.argv.includes("--apply");
  const sample = Number(process.argv.find(arg => arg.startsWith("--sample="))?.split("=")[1] ?? 0);
  if (!Number.isSafeInteger(sample) || sample < 0 || (sample && apply))
    throw new Error("Invalid sample");
  const objects = new Map<string, number>();
  for await (const page of paginateListObjectsV2({ client: client() }, { Bucket, Prefix: PHOTO_PREFIX })) {
    for (const { Key, Size } of page.Contents ?? []) {
      if (Key) objects.set(Key, Size ?? 0);
    }
  }
  const originals = [...objects.keys()].filter(key => previewKey(key));
  const unrecognized = [...objects.keys()].filter(key =>
    !previewKey(key) && !key.endsWith(".288.webp") && !key.endsWith("/")
  ).length;
  const missing = originals.filter(key => !objects.has(previewKey(key)!));
  const stats = { apply, originals: originals.length, unrecognized, missing: missing.length,
    processed: 0, failed: 0, originalBytes: 0, previewBytes: 0 };
  for (const Key of apply ? missing : missing.slice(0, sample)) {
    try {
      if (objects.get(Key)! > MAX_FILE_SIZE) throw new Error("Too large");
      const { Body } = await client().send(new GetObjectCommand({ Bucket, Key }));
      if (!Body) throw new Error("Missing body");
      const original = Buffer.from(await Body.transformToByteArray());
      const preview = await createPreview(original);
      if (apply) await savePreview(Key, preview);
      stats.processed++;
      stats.originalBytes += original.length;
      stats.previewBytes += preview.length;
    } catch (error) {
      stats.failed++;
      console.error("Ошибка обработки", (error as Error).name);
    }
  }
  console.log(stats);
  if (stats.failed || unrecognized) process.exitCode = 1;
}

main().catch(error => {
  console.error("Не удалось проверить хранилище", error.name, error.$metadata?.httpStatusCode);
  process.exitCode = 1;
});
