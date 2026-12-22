import assert from "node:assert/strict";
import { test } from "node:test";

import { keepStorageFor } from "./person-storage.ts";

test("what one person left on a device is gone for the next and there for them again", () => {
  const held = new Map<string, string>();
  const storage = {
    get length() {
      return held.size;
    },
    key: (index: number) => [...held.keys()][index] ?? null,
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
  keepStorageFor(storage, "ada");
  held.set("novogent:draft:b~1", "My raise");
  held.set("novogent:spoken:b~1", "[]");
  held.set("novogent:palette-recent", "[]");
  held.set("novogent:appearance", "dark");
  keepStorageFor(storage, "ada");
  assert.equal(held.get("novogent:draft:b~1"), "My raise");
  keepStorageFor(storage, "mert");
  assert.deepEqual([...held.keys()], ["novogent:person", "novogent:appearance"]);
});
