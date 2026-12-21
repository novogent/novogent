import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { executePassword, passwordAction, passwordResult } from "./password-actions";

function home() {
  return new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
}

test("replacing or removing a key affects only the selected home even for namesake profiles", async () => {
  const name = "NOTES_KEY";
  function withKey() {
    const hub = home();
    let value: string | null = randomBytes(12).toString("hex");
    hub.api.request = async (method, path, request) => {
      assert.equal(request.profile, "ada");
      if (path === "/api/config") {
        assert.equal(request.query?.include_defaults, false);
        return request.schema.parse({ terminal: { env_passthrough: [] }, private: value });
      }
      assert.equal(path, "/api/env");
      if (method === "GET")
        return request.schema.parse(
          value ? { [name]: { is_set: true, is_password: true, value } } : {},
        );
      const body = z
        .object({ key: z.literal(name), value: z.string().optional() })
        .parse(request.body);
      if (method === "PUT" && body.value) value = body.value;
      else if (method === "DELETE") value = null;
      else assert.fail("Unexpected key request");
      return request.schema.parse({});
    };
    return { hub, read: () => value };
  }
  const first = withKey();
  const second = withKey();
  const original = first.read();
  const value = randomBytes(12).toString("hex");
  const replace = { op: "replaceKey", name, value } as const;
  assert.equal(passwordAction.safeParse({ ...replace, profile: "bora" }).success, false);
  assert.deepEqual(await executePassword(second.hub, "ada", replace), { op: "replaceKey" });
  assert.equal(second.read() === value, true);
  const result = await executePassword(second.hub, "ada", { op: "keys" });
  assert.equal(result.op, "keys");
  assert.equal(result.keys[0]?.name, name);
  assert.equal(JSON.stringify(passwordResult.parse(result)).includes(value), false);
  assert.equal(
    passwordResult.safeParse({ op: "keys", keys: [{ ...result.keys[0], value }] }).success,
    false,
  );
  assert.deepEqual(await executePassword(second.hub, "ada", { op: "removeKey", name }), {
    op: "removeKey",
    removed: true,
  });
  assert.equal(second.read() === null, true);
  assert.equal(first.read() === original, true);
  await assert.rejects(
    executePassword(second.hub, "ada", replace),
    (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND",
  );
});

test("vault writes are profile-bound and vault data and refusals contain only metadata", async () => {
  const hub = home();
  const password = randomBytes(12).toString("hex");
  const item = {
    kind: "login",
    label: "Notes",
    site: "example.com",
    identifierType: "username",
    identifier: "example",
    password,
  } as const;
  const add = { op: "add", item } as const;
  assert.equal(passwordAction.safeParse({ ...add, alsoFor: ["ada"] }).success, false);
  assert.equal(
    passwordAction.safeParse({ ...add, item: { ...item, profile: "bora" } }).success,
    false,
  );
  hub.bot("ada").call = async (method, params, schema) => {
    assert.equal(params.profile, "ada");
    switch (method) {
      case "vault.add":
        assert.equal(params.origin, "https://example.com");
        assert.equal(
          z.object({ password: z.string() }).parse(params.secret).password === password,
          true,
        );
        return schema.parse({ id: "v" });
      case "vault.list":
        return schema.parse({
          items: [{ id: "v", kind: "login", label: "Notes", backend: "local", password }],
        });
      case "vault.sources":
        return schema.parse({ sources: [] });
      case "vault.unlock":
        assert.equal(params.password === password, true);
        throw new Error(`Locked: ${password}`);
      default:
        assert.fail("Unexpected vault operation");
    }
  };
  assert.deepEqual(await executePassword(hub, "ada", add), { op: "add", result: { ok: true } });
  const result = await executePassword(hub, "ada", { op: "overview" });
  assert.equal(result.op, "overview");
  assert.equal(result.overview.available, true);
  assert.equal(result.overview.items[0]?.source, "own");
  assert.equal(JSON.stringify(passwordResult.parse(result)).includes(password), false);
  assert.deepEqual(await executePassword(hub, "ada", { op: "unlock", source: "notes", password }), {
    op: "unlock",
    result: { ok: false, reason: "unlock" },
  });
});

test("key conflicts stay distinct and provider exceptions cannot carry a secret back", async () => {
  const hub = home();
  const action = {
    op: "addKey",
    name: "NOTES_KEY",
    value: randomBytes(12).toString("hex"),
  } as const;
  hub.api.request = async (_method, _path, request) =>
    request.schema.parse({ [action.name]: { is_set: true } });
  assert.deepEqual(await executePassword(hub, "ada", action), { op: "addKey", status: "taken" });
  assert.deepEqual(await executePassword(hub, "ada", { ...action, name: "PATH" }), {
    op: "addKey",
    status: "refused",
  });
  hub.api.request = async () => {
    throw new Error(action.value);
  };
  await assert.rejects(
    executePassword(hub, "ada", action),
    (error: unknown) =>
      error instanceof ORPCError &&
      error.code === "SERVICE_UNAVAILABLE" &&
      !error.message.includes(action.value) &&
      !error.cause,
  );
});
