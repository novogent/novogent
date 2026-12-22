import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import { appPromptInputSchema } from "../schemas/apps";
import {
  appFrameUrl,
  bridgeGrant,
  bridgeGrantHolds,
  frameKeyOf,
  serveAppFrame,
  workspaceFrameKey,
} from "./frame";

const app = { name: "notes", id: "app-1", bot: `b~${"a".repeat(32)}` };
const viewer = { user: { id: "u1" }, session: { id: "s1" } };

test("temporary frame grants belong to one database", (t) => {
  const first = createTestDatabase();
  t.after(() => first.close());
  const second = createTestDatabase();
  t.after(() => second.close());
  const grant = bridgeGrant(workspaceFrameKey(first), app, viewer);
  assert.ok(bridgeGrantHolds(workspaceFrameKey(first), app, viewer, grant));
  assert.equal(bridgeGrantHolds(workspaceFrameKey(second), app, viewer, grant), false);
});

test("the bridge accepts only the granted version, Bot, viewer and sign-in until expiry", () => {
  const key = frameKeyOf(undefined);
  const now = Date.now();
  const grant = bridgeGrant(key, app, viewer, now);
  const expires = Number(grant.split(".")[0]) * 1000;
  assert.ok(bridgeGrantHolds(key, app, viewer, grant, now));
  assert.ok(bridgeGrantHolds(key, app, viewer, grant, expires - 1));
  assert.equal(bridgeGrantHolds(key, app, viewer, grant, expires), false);
  for (const other of [{ name: "other" }, { id: "app-2" }, { bot: `b~${"b".repeat(32)}` }]) {
    assert.equal(bridgeGrantHolds(key, { ...app, ...other }, viewer, grant, now), false);
  }
  for (const other of [{ user: { id: "u2" } }, { session: { id: "s2" } }]) {
    assert.equal(bridgeGrantHolds(key, app, { ...viewer, ...other }, grant, now), false);
  }
  const asset = appFrameUrl(key, app.id, viewer.session.id, now).split("/").at(-2);
  assert.ok(asset);
  assert.equal(bridgeGrantHolds(key, app, viewer, asset, now), false);
  assert.equal(bridgeGrantHolds(key, app, viewer, `${grant}.extra`, now), false);
  assert.equal(bridgeGrantHolds(frameKeyOf(undefined), app, viewer, grant, now), false);
});

test("an app's page opens in a frame and never as a page of its own", async (t) => {
  const db = createTestDatabase();
  t.after(() => db.close());
  const key = frameKeyOf(undefined);
  const url = `http://novogent.test${appFrameUrl(key, app.id, viewer.session.id)}`;
  const answer = async (headers: Record<string, string>) => {
    const deps = { db: db.db, key, bridge: "", ancestors: [] };
    const response = await serveAppFrame(new Request(url, { headers }), deps);
    assert.equal(response.headers.get("vary"), "sec-fetch-dest");
    return response.text();
  };
  assert.match(await answer({ "sec-fetch-dest": "document" }), /only inside Novogent/);
  // Past that, this address fails on its sign-in, which the test has not made.
  assert.match(await answer({ "sec-fetch-dest": "iframe" }), /expired/);
  assert.match(await answer({}), /expired/);
});

test("a frame prompt cannot select a recipient or override the hidden turn", () => {
  const input = {
    app: app.name,
    grant: bridgeGrant(frameKeyOf(undefined), app, viewer),
    prompt: "Hi",
  };
  assert.ok(appPromptInputSchema.safeParse(input).success);
  for (const extra of [
    { botId: app.bot },
    { hidden: false },
    { prompt: "  " },
    { prompt: "a".repeat(441) },
  ]) {
    assert.equal(appPromptInputSchema.safeParse({ ...input, ...extra }).success, false);
  }
});
