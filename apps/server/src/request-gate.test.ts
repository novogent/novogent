import assert from "node:assert/strict";
import { test } from "node:test";

import { BOT_FILE_MAX_BYTES } from "@novogent/api/schemas/bots";
import { UPLOAD_CHUNK_BYTES } from "@novogent/api/schemas/files";
import { ORPCError, ValidationError } from "@orpc/server";

import {
  bodyMaximum,
  failureText,
  loggedAddress,
  SIGNED_IN_BODY,
  SIGNED_OUT_BODY,
} from "./request-gate";

test("a body's limit follows its caller and the file its procedure takes", () => {
  const member = { superadmin: false };
  const owner = { superadmin: true };
  assert.equal(bodyMaximum("/botAdmin/import", undefined), SIGNED_OUT_BODY);
  assert.equal(bodyMaximum("/botAdmin/import", member), SIGNED_IN_BODY);
  assert.ok(bodyMaximum("/botAdmin/import", owner) > BOT_FILE_MAX_BYTES);
  assert.ok(bodyMaximum("/bots/upload", member) > 25 * 1024 * 1024);
  assert.ok(bodyMaximum("/files/uploadChunk", member) > UPLOAD_CHUNK_BYTES);
  assert.equal(bodyMaximum("/bots/%75pload", member), SIGNED_IN_BODY);
});

test("the log keeps no key an address carries", () => {
  assert.equal(
    loggedAddress("--> GET /api/templates/k3y 200 2ms"),
    "--> GET /api/templates/* 200 2ms",
  );
  assert.equal(
    loggedAddress("<-- GET /app-frame/v1/k3y/a.js?t=k3y"),
    "<-- GET /app-frame/v1/*/a.js",
  );
});

test("the log names a refused input's fields and never what was typed in them", () => {
  const cause = new ValidationError({
    message: "Input validation failed",
    issues: [{ message: "too short", path: ["name"] }],
    data: { name: "", value: "typed-secret" },
  });
  const text = failureText(new ORPCError("BAD_REQUEST", { cause }));
  assert.match(text, /name/);
  assert.doesNotMatch(text, /typed-secret/);
});
