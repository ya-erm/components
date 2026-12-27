import assert from "node:assert/strict";
import test from "node:test";
import { catalogId } from "../lib/pocket-id";

const owner = "0e88bd36-5ced-4813-bf86-a32256c27f24";
const existing = "4ae3b724-34e4-49ae-b379-87ef30760c25";
const resolve = (sub: string) => catalogId(sub, owner, existing);

test("only the mapped subject reuses the existing password catalog", () => {
  assert.equal(resolve(owner), existing);
  assert.notEqual(resolve(existing), existing);
  assert.notEqual(resolve("ya-erm"), existing);
  assert.throws(() => resolve(""));
  assert.throws(() => catalogId("someone", "", existing));
});

test("other subjects get stable isolated storage keys", () => {
  assert.equal(resolve("alice"), resolve("alice"));
  assert.notEqual(resolve("alice"), resolve("bob"));
  assert.match(resolve("../alice"), /^pid-[0-9a-f]{64}$/);
});
