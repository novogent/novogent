import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { enrollmentFixture } from "./enrollment.fixtures";
import { executeHook, hookAction, hookResult } from "./hook-actions";

const routineId = "shared";
const read = { op: "read", routineId } as const;
const save = { op: "save", routineId, signer: "github", events: [], newSecret: false } as const;
const toggle = { op: "setOn", routineId, on: false } as const;
const attempt = { op: "try", routineId, event: "push", sample: "{}", recent: 0 } as const;
const forward = { op: "forward", routineId, recent: 0, headers: {}, body: "" } as const;

test("only the binding chooses a destination and only save may return a generated secret", () => {
  for (const invalid of [
    { ...read, profile: "other" },
    { ...save, host: "other" },
    { ...toggle, port: 65536 },
    { ...attempt, sample: "[1]" },
    { ...forward, port: 5735 },
    { ...forward, headers: { authorization: "private" } },
    { ...forward, body: Buffer.alloc(1_048_577).toString("base64") },
    { ...forward, body: "not valid" },
  ])
    assert.equal(hookAction.safeParse(invalid).success, false);
  const result = {
    status: "ok",
    listener: "off",
    hook: null,
    secret: randomBytes(32).toString("base64url"),
  };
  assert.equal(hookResult.safeParse({ op: "save", result }).success, true);
  assert.equal(hookResult.safeParse({ op: "read", result }).success, false);
  assert.equal(hookResult.safeParse({ op: "setOn", result }).success, false);
  assert.equal(
    hookResult.safeParse({ op: "forward", result: { code: 202, status: "accepted", headers: {} } })
      .success,
    false,
  );
});

test("no subscription or listener operation follows a same-ID job in another profile", async (t) => {
  const { second } = await enrollmentFixture(t);
  const paths: string[] = [];
  second.api.request = async (_method, path, input) => {
    paths.push(path);
    assert.equal(input.query?.profile, "default");
    return input.schema.parse([{ id: routineId, profile: "other" }]);
  };
  for (const action of [read, { ...save, events: [] }, toggle, attempt, forward]) {
    const reply = await executeHook(second, "default", action);
    if (reply.op === "forward") assert.equal(reply.result.code, 404);
    else assert.equal(reply.result.status, "missing");
  }
  assert.deepEqual(paths, Array(5).fill("/api/cron/jobs"));
});

test("a static route or a foreign subscription cannot take over a routine's address", async (t) => {
  const { second } = await enrollmentFixture(t);
  let shadowed = true;
  let owned = false;
  let enabled = true;
  const changes: string[] = [];
  const name = "default-shared";
  second.api.request = async (method, path, input) => {
    if (path === "/api/cron/jobs")
      return input.schema.parse([{ id: routineId, profile: "default" }]);
    if (path === "/api/config")
      return input.schema.parse({
        platforms: {
          webhook: { enabled: false, extra: { routes: shadowed ? { [name]: {} } : {} } },
        },
      });
    if (path === "/api/webhooks")
      return input.schema.parse({
        subscriptions: [
          {
            name,
            signature: "github",
            enabled,
            secret_set: true,
            description: owned
              ? "Starts routine shared of default (Novogent)"
              : "Another subscription",
          },
        ],
      });
    changes.push(path);
    assert.equal(method, "PUT");
    assert.equal(input.profile, "default");
    assert.deepEqual(input.body, { enabled: false });
    enabled = false;
    return input.schema.parse({ ok: true });
  };
  const setOff = () => executeHook(second, "default", toggle);
  assert.deepEqual(await setOff(), { op: "setOn", result: { status: "refused" } });
  shadowed = false;
  assert.deepEqual(await setOff(), { op: "setOn", result: { status: "refused" } });
  assert.deepEqual(changes, []);
  owned = true;
  assert.deepEqual(await setOff(), {
    op: "setOn",
    result: {
      status: "ok",
      hook: { on: false, signer: "github", events: [], rules: [], perHour: 30 },
      listener: "off",
    },
  });
  assert.deepEqual(changes, ["/api/webhooks/default-shared/enabled"]);
});
