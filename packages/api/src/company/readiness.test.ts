import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub, HermesProfile } from "@novogent/hermes";
import { call } from "@orpc/server";
import type { z } from "zod";

import { testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { startNotifications, type Notifier } from "../push/notifier";
import { appRouter } from "../routers";
import type { Readiness, ReadinessItemId } from "../schemas/setup";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

// `setup.readiness` through the real procedure and every owner read it calls, with a stand-in hub
// that answers as the development Hermes (1.0.5) does for a company with only its main Bot, a
// database of a new installation and, where an item needs one, an installation folder as
// `novogent onboard --no-service` leaves it. A gateway method the stand-in does not serve is
// refused as Hermes refuses an unknown one.

let store: TestDatabase;
let notifier: Notifier;
const folders: string[] = [];
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

beforeEach(() => {
  store = createTestDatabase();
  notifier = startNotifications({
    db: store.db,
    hermes: () => Promise.reject(new Error("The watcher is a stand-in here")),
    compose: () => null,
    subject: "https://novogent.test",
    watch: async () => ({ stop() {} }),
  });
});
afterEach(() => {
  notifier.stop();
  store.close();
});

const BUCKET = "acme-private-backups";

/** An installation on local access whose backups are on, copied to S3, with none run yet. */
function installation(): string {
  const folder = mkdtempSync(join(tmpdir(), "novogent-readiness-"));
  folders.push(folder);
  mkdirSync(join(folder, "versions", "v1"), { recursive: true });
  symlinkSync(join(folder, "versions", "v1"), join(folder, "current"));
  const at = "2026-12-01T00:00:00.000Z";
  writeFileSync(
    join(folder, "install.json"),
    JSON.stringify({
      schema: 1,
      version: "0.0.1",
      language: "en",
      port: 5841,
      workspace: join(folder, "workspace"),
      hermes: {
        mode: "separate",
        bin: "/usr/bin/hermes",
        agentDir: "/opt/hermes",
        home: join(folder, "hermes"),
        lockDir: join(folder, "hermes-locks"),
        version: null,
      },
      node: { source: "system", folder: "/opt/node/bin", version: "24.0.0" },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: at,
      updatedAt: at,
    }),
  );
  writeFileSync(join(folder, "novogent.env"), "PORT=5841\nHOST=127.0.0.1\n");
  writeFileSync(
    join(folder, "backup.json"),
    JSON.stringify({
      on: true,
      recipient: "age1testrecipient",
      schedule: "0 3 * * *",
      keep: 7,
      folder: join(folder, "secret-disk"),
      s3: {
        endpoint: "https://s3.example.test",
        region: "auto",
        bucket: BUCKET,
        prefix: "",
        accessKeyId: "AKIATEST",
        secretAccessKey: "test-secret-access-key",
      },
      last: null,
    }),
  );
  return folder;
}

const notServed = (what: string) =>
  Object.assign(new Error(`Hermes does not serve ${what}`), { code: -32601 });

/** A company Hermes with only its main Bot, which has no model yet, and no messaging app. */
function freshHermes(): HermesHub {
  const routes: Record<string, unknown> = {
    "GET /api/tools/toolsets": [],
    "GET /api/profiles/sessions": { total: 0, profile_totals: { default: 0 } },
    "GET /api/messaging/platforms": { platforms: [] },
    "GET /api/status": { gateway_running: false, gateway_platforms: {} },
    "GET /api/hermes/update/check": { update_available: false, current_version: "1.0.5" },
    "GET /api/tools/toolsets/stt/config": {
      providers: [
        { name: "Local Whisper", status: "needs_setup", is_active: true, post_setup: "whisper" },
      ],
    },
    "GET /api/tools/toolsets/tts/config": {
      providers: [{ name: "Microsoft Edge TTS", status: "ready", is_active: true }],
    },
    "GET /api/env": {},
    "GET /api/config": {},
  };
  const methods: Record<string, unknown> = { "setup.runtime_check": { ok: false } };
  const main: HermesProfile = { name: "default", is_default: true, model: null };
  return {
    listBots: async () => [main],
    isCurrent: (bot: { profile: string }) => bot.profile === main.name,
    channelSetups: { telegram: { get: () => null }, whatsapp: { get: () => null } },
    bot: (profile: string) => ({
      profile,
      call: async (method: string, _params: unknown, schema: z.ZodType) => {
        if (!(method in methods)) throw notServed(method);
        return schema.parse(methods[method]);
      },
    }),
    api: {
      request: async (method: string, path: string, options?: { schema?: z.ZodType }) => {
        const key = `${method} ${path}`;
        if (!(key in routes)) throw notServed(key);
        return options?.schema ? options.schema.parse(routes[key]) : routes[key];
      },
    },
  } as unknown as HermesHub;
}

const signedIn = (superadmin: boolean): Promise<Session> =>
  testPerson(store.db, superadmin ? "owner-1" : "member-1", { owner: superadmin });

function context(session: Session, hermes: () => Promise<HermesHub>, home?: string): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: ["http://localhost:5841"],
    hermes,
    ...(home ? { installation: home } : {}),
  };
}

const readiness = (at: Context): Promise<Readiness> =>
  call(appRouter.setup.readiness, undefined, { context: at });

const itemOf = (found: Readiness, id: ReadinessItemId) => {
  const item = found.items.find((each) => each.id === id);
  assert.ok(item, `the list has ${id}`);
  return item;
};

test("a fresh installation lists the model as missing with the actions that connect one", async () => {
  const hub = freshHermes();
  await bindTestProfiles(store.db, hub, ["default"]);
  const found = await readiness(context(await signedIn(true), async () => hub));
  assert.deepEqual(found.main, { id: botIdOf(hub, "default"), name: "default" });
  const model = itemOf(found, "mainModel");
  assert.equal(model.state, "missing");
  assert.equal(model.reason, "modelMissing");
  assert.deepEqual(
    model.fixes.map((each) => [each.action, each.input]),
    [
      ["accounts.addKey", "key"],
      ["accounts.signInStart", "browser"],
    ],
  );
  assert.equal(itemOf(found, "company").reason, "companyNew");
  assert.equal(itemOf(found, "company").state, "ready");
  assert.equal(itemOf(found, "company").optional, true);
  const messaging = itemOf(found, "messaging");
  assert.equal(messaging.optional, true);
  assert.equal(messaging.state, "ready");
  assert.equal(messaging.reason, "messagingNone");
  assert.deepEqual(
    found.items.filter((each) => each.optional && each.state === "missing").map((each) => each.id),
    [],
  );
});

test("a member reads whether the owners' items are ready, and nothing of their places or keys", async () => {
  const hub = freshHermes();
  await bindTestProfiles(store.db, hub, ["default"]);
  const home = installation();
  const owner = await readiness(context(await signedIn(true), async () => hub, home));
  const ownerBackups = itemOf(owner, "backups");
  assert.equal(ownerBackups.reason, "backupsNotYet");
  assert.deepEqual(ownerBackups.fixes, [
    { action: "backups.run", input: "none", botId: null, subject: null },
  ]);
  const remote = itemOf(owner, "remoteAccess");
  assert.equal(remote.reason, "remoteLocal");
  assert.equal(remote.fixes[0]?.action, null, "no action a Bot would run");
  assert.match(remote.detail, /An owner opens Settings, Remote access .* on their own device/);

  const member = await readiness(context(await signedIn(false), async () => hub, home));
  for (const id of ["backups", "remoteAccess", "phone"] as const) {
    const item = itemOf(member, id);
    assert.equal(item.reason, "ownerNotReady", id);
    assert.deepEqual(item.fixes, [], id);
  }
  assert.equal(member.main, null, "a Bot the member was not given has no name here");
  assert.ok(member.items.every((item) => item.bots.length === 0));
  const shown = JSON.stringify(member);
  assert.ok(!shown.includes(BUCKET), "no backup storage");
  assert.ok(!shown.includes(home), "no path on the server");
  assert.ok(!shown.includes("test-secret-access-key"), "no key");
});

test("a container whose backups stay in its own volume is told to copy them out", async (t) => {
  const home = installation();
  rmSync(join(home, "install.json"));
  const at = "2026-12-02T03:00:00.000Z";
  const place = { folder: null, s3: null, on: true, recipient: "age1testrecipient" };
  const last = {
    at,
    name: "novogent-backup-2026-12-02-030000.age",
    size: 1,
    missing: [],
    folder: null,
    s3: null,
    problem: null,
  };
  writeFileSync(
    join(home, "backup.json"),
    JSON.stringify({ ...place, schedule: "0 3 * * *", keep: 7, last }),
  );
  const before = { NOVOGENT_HOME: process.env.NOVOGENT_HOME, HERMES_HOME: process.env.HERMES_HOME };
  Object.assign(process.env, { NOVOGENT_HOME: home, HERMES_HOME: join(home, "hermes") });
  t.after(() => {
    for (const [name, value] of Object.entries(before))
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  });
  const silent = () => Promise.reject(new Error("Hermes is not running"));
  const found = itemOf(await readiness(context(await signedIn(true), silent, home)), "backups");
  assert.deepEqual([found.state, found.reason], ["attention", "backupsSameVolume"]);
});

test("with Hermes out of reach its items cannot be read, and the server's own still answer", async () => {
  const home = installation();
  const found = await readiness(
    context(await signedIn(true), () => Promise.reject(new Error("Hermes is not running")), home),
  );
  assert.equal(found.main, null);
  for (const id of ["mainModel", "botModels", "tools", "company", "messaging"] as const) {
    assert.equal(itemOf(found, id).state, "unknown", id);
    assert.equal(itemOf(found, id).reason, "unread", id);
  }
  assert.equal(itemOf(found, "backups").reason, "backupsNotYet");
  assert.equal(itemOf(found, "remoteAccess").reason, "remoteLocal");
  assert.equal(itemOf(found, "phone").reason, "phoneMissing");
});
