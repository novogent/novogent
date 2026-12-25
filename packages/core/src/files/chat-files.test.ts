import assert from "node:assert/strict";
import { test } from "node:test";

import { fileRefWords } from "@novogent/api/schemas/file-ref";

import { chatFileKey } from "./chat-files.ts";

const address = (path: string, at: number, mac = "a") =>
  `nf1.${mac.repeat(32)}.${fileRefWords({
    botId: "bot",
    binding: "here",
    place: "chat:",
    path,
    at,
    name: path.split("/").pop() ?? path,
  })}`;
const key = (path: string, door: "deliverable" | "image" = "deliverable") =>
  chatFileKey("bot", { door, path }, door === "image" ? "blob" : "text");

test("a file its Bot worked on again is not answered with the text read before", () => {
  assert.notDeepEqual(key(address("/w/plan.md", 1000)), key(address("/w/plan.md", 2000)));
  assert.notDeepEqual(
    key(address("/w/chart.png", 1000), "image"),
    key(address("/w/chart.png", 2000), "image"),
  );
});

test("one version signed twice is read once", () => {
  assert.deepEqual(key(address("/w/plan.md", 1000, "a")), key(address("/w/plan.md", 1000, "b")));
});
