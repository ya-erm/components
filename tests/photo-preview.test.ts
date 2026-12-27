import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { createPreview } from "../lib/create-preview";
import { previewKey, previewUrl } from "../lib/photo-preview";

const storage = "https://storage.example.org/bucket";
const key = "public/images/owner-1/test.jpg";

test("only stored originals have a deterministic preview URL", () => {
  const src = storage + "/" + key;
  assert.equal(previewUrl(src, storage + "/"), src + ".288.webp");
  assert.equal(previewKey(key + ".288.webp"), null);
  const nested = "public/images/owner-1/_webp-q95/" + "a".repeat(64) + ".webp";
  assert.equal(previewUrl(storage + "/" + nested, storage), storage + "/" + nested + ".288.webp");
  assert.equal(previewKey(nested + ".288.webp"), null);
  assert.equal(previewKey("public/images/owner-1/../photo.webp"), null);
  for (const url of [src + "?signed=1", src + ".288.webp", "https://cdn.example.org/" + key,
    storage + "/users/a/photo.jpg", storage + ".other/" + key]) {
    assert.equal(previewUrl(url, storage), url);
  }
  assert.equal(previewUrl(src, undefined), src);
});

test("preview respects orientation, aspect ratio and never upscales", async () => {
  for (const [width, height, orientation, expectedW, expectedH] of [
    [800, 400, 1, 288, 144], [800, 400, 6, 144, 288], [42, 51, 1, 42, 51],
  ]) {
    const input = await sharp({ create: { width, height, channels: 3, background: "blue" } })
      .withMetadata({ orientation }).jpeg().toBuffer();
    const result = await sharp(await createPreview(input)).metadata();
    assert.deepEqual([result.format, result.width, result.height], ["webp", expectedW, expectedH]);
  }
});

test("all upload formats produce static WebP, corrupt bytes are rejected", async () => {
  for (const format of ["png", "jpeg", "gif", "avif", "webp"] as const) {
    const input = await sharp({ create: { width: 20, height: 20, channels: 4, background: "red" } })
      .toFormat(format).toBuffer();
    assert.equal((await sharp(await createPreview(input)).metadata()).format, "webp");
  }
  await assert.rejects(createPreview(Buffer.from("invalid")));
});
