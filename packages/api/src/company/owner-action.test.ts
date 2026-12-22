import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { companyAppearance } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { testPerson } from "../access/access.fixtures";
import { actionsOf } from "../bot-calls";
import type { ServerContext } from "../context";
import { appRouter } from "../routers";
import { ToolRefusal } from "./desk";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { checkOwnerAction, NOT_IN_INPUT, runOwnerAction } from "./owner-action";

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
});
afterEach(async () => {
  await hub.close();
  store.close();
});

const server = (): ServerContext => ({
  db: store.db,
  hermes: async () => hub,
  trustedOrigins: [],
});
const APPEARANCE = { name: "company.setAppearance", input: { hue: 140, colour: null } };

test("an action that could never run, or fills a secret, is refused before an owner is asked", async () => {
  const refused = (words: RegExp) => (error: unknown) =>
    error instanceof ToolRefusal && words.test(error.message);
  const check = (name: string, input: Record<string, unknown> = {}) =>
    checkOwnerAction(server(), ada, { name, input });
  await assert.rejects(check("nothing.here"), refused(/find_novogent_action/));
  await assert.rejects(check("bots.send"), refused(/^bots\.send: /));
  await assert.rejects(check("invitations.create"), refused(/on their own device/));
  await assert.rejects(
    check("abilities.setUpTool", { botId: ada, name: "web", values: { WEB_KEY: randomUUID() } }),
    refused(/leave values\.\* out/),
  );
  await assert.rejects(check("company.setAppearance", { hue: "red" }), refused(/does not fit/));
  await assert.rejects(
    check("passwords.addKey", { botId: ada, name: "NOTES_KEY", value: randomUUID() }),
    refused(/leave value out/),
  );
});

test("an action whose input does not show what it does is not asked for", async () => {
  const known = actionsOf(appRouter);
  for (const name of NOT_IN_INPUT) {
    assert.ok("action" in (known.get(name) ?? {}), `${name} is an action a Bot runs`);
    await assert.rejects(
      checkOwnerAction(server(), ada, { name, input: { folder: "company/invoices" } }),
      (error: unknown) =>
        error instanceof ToolRefusal && /input does not show what/.test(error.message),
    );
  }
  assert.ok(NOT_IN_INPUT.has("apps.publish") && NOT_IN_INPUT.has("apps.restore"));
});

test("an allowed action runs as the owner who allowed it, and not for a former owner", async () => {
  await testPerson(store.db, "boss", { owner: true, on: [ada] });
  await testPerson(store.db, "member", { on: [ada] });
  await checkOwnerAction(server(), ada, APPEARANCE);
  const changedBy = async () => (await store.db.select().from(companyAppearance))[0]?.updatedBy;
  assert.match(await runOwnerAction(server(), ada, APPEARANCE, "member"), /^It did not run/);
  assert.equal(await changedBy(), undefined);

  assert.match(await runOwnerAction(server(), ada, APPEARANCE, "boss"), /^It ran .*"hue":140/);
  assert.equal(await changedBy(), "boss");
});
