import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, type KeyObject } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { auditEntry } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { layoutOf } from "@novogent/installer";
import {
  keyLine,
  packageUrl,
  readRun,
  sealRelease,
  writeRun,
  type ReleaseManifest,
  type ReleaseRun,
} from "@novogent/installer/release";

import { updateChangeSchema } from "../schemas/updates";
import { UpdateDesk, UpdateRefused, type UpdateParts } from "./desk";
import type { UpdateNews } from "./tell";

// Novogent's own updates on an installation in a temporary folder: what the timer does with a
// signed release, what owners are told and how often, and what their presses change. The channel
// and the updating process are stand-ins; the keys are made for each run.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const OLD = { version: "0.0.7", builtAt: "2026-12-01T00:00:00.000Z" };
const OWNER = { kind: "person", id: "owner-1" } as const;

let store: TestDatabase;
let home: string;
let now: number;
let told: UpdateNews[];
let withdrawn: string[];
let reachable: boolean;
let channel: string;
let working: boolean;
let started: number;
let key: { privateKey: KeyObject; publicKey: KeyObject };

const seal = (version: string, fields: Partial<ReleaseManifest> = {}) =>
  sealRelease(
    {
      schema: 1,
      product: "novogent",
      version,
      builtAt: `2026-12-${version.endsWith("9") ? 12 : 10}T00:00:00.000Z`,
      commit: "a".repeat(40),
      issuedAt: new Date(now).toISOString(),
      package: { url: packageUrl(version), sha512: "0".repeat(128), bytes: 1 },
      securityVersion: version,
      urgentVersion: null,
      notes: { en: "Fixes a problem.", tr: "Bir sorunu giderir." },
      minHermes: "1.0.0",
      critical: [],
      ...fields,
    },
    key.privateKey,
  );

/** The desk as a server that has just started makes it. */
const desk = (parts: Partial<UpdateParts> = {}) =>
  new UpdateDesk(
    {
      db: store.db,
      home,
      working: async () => working,
      hermesUpdating: () => false,
      tell: async (news) => {
        if (!reachable) return null;
        told.push(news);
        return [`card-${told.length}`];
      },
      withdraw: async (cards) => void withdrawn.push(...cards),
      log: () => undefined,
    },
    {
      keys: [keyLine(key.publicKey)],
      now: () => now,
      fetcher: async () => new Response(channel),
      way: () => "here",
      readHermes: async () => ({ version: "1.0.5", shared: false }),
      start: async (at, release, by) => {
        started += 1;
        const { version, builtAt } = release;
        const run: ReleaseRun = {
          id: randomUUID(),
          by,
          from: OLD,
          to: { version, builtAt },
          startedAt: new Date().toISOString(),
          pid: null,
          stage: "starting",
          end: null,
        };
        writeRun(at, run);
        return run;
      },
      ...parts,
    },
  );

/** Puts `build` in place as what runs. */
function runNow(build: typeof OLD): void {
  const layout = layoutOf(home);
  const root = join(layout.versions, build.version);
  mkdirSync(root, { recursive: true });
  const { version, builtAt } = build;
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "novogent", version, novogent: { commit: null, builtAt } }),
  );
  rmSync(layout.current, { force: true });
  symlinkSync(root, layout.current);
}

/** Changes the record the updating process keeps. */
const change = (fields: Partial<ReleaseRun>) => {
  const run = readRun(home);
  assert.ok(run);
  writeRun(home, { ...run, ...fields });
};
const ended = (problem: "update" | null) =>
  change({ end: { at: new Date(now).toISOString(), problem, detail: null, answering: true } });

const kinds = () => told.map((news) => news.kind);
const records = async () =>
  (await store.db.select().from(auditEntry).orderBy(auditEntry.at)).map((row) => ({
    by: row.actorKind,
    ...updateChangeSchema.parse(row.after),
  }));

beforeEach(() => {
  store = createTestDatabase();
  home = mkdtempSync(join(realpathSync(tmpdir()), "novogent-desk-"));
  now = Date.now();
  told = [];
  withdrawn = [];
  reachable = true;
  working = false;
  started = 0;
  key = generateKeyPairSync("ed25519");
  runNow(OLD);
  channel = seal("0.0.8");
});
afterEach(() => {
  store.close();
  rmSync(home, { recursive: true, force: true });
});

test("a security update is announced once, installs between turns and is reported once", async () => {
  await desk().tick();
  await desk().tick();
  assert.deepEqual(kinds(), ["will"]);
  assert.equal(started, 0);
  now += 2 * HOUR;
  working = true;
  await desk().tick();
  assert.equal(started, 0, "a turn is under way");
  working = false;
  await desk().tick();
  await desk().tick();
  assert.equal(started, 1);

  // The server restarts on the new version while the updating process still works, then it ends.
  runNow({ version: "0.0.8", builtAt: "2026-12-10T00:00:00.000Z" });
  await desk().tick();
  assert.deepEqual(kinds(), ["will"]);
  ended(null);
  reachable = false;
  await desk().tick();
  reachable = true;
  await desk().tick();
  await desk().tick();
  assert.deepEqual(kinds(), ["will", "done"]);
  assert.deepEqual(withdrawn, ["card-1"]);
  assert.deepEqual(await records(), [
    { by: "system", kind: "installed", version: "0.0.8", from: "0.0.7" },
  ]);
  assert.equal((await desk().view()).waiting, null);
});

test("an update cut off by a crash is told as failed and tried again later", async () => {
  await desk().tick();
  now += 2 * HOUR;
  await desk().tick();
  assert.equal(started, 1);
  change({ startedAt: new Date(now - 3 * HOUR).toISOString() });
  await desk().tick();
  await desk().tick();
  assert.deepEqual(kinds(), ["will", "failed"]);
  assert.equal((await desk().view()).last?.problem, "interrupted");
  assert.equal(started, 1, "not again at once");
  now += DAY;
  await desk().tick();
  assert.equal(started, 2);
  assert.equal((await records()).length, 1);

  // Two more failures end the tries, and owners read that too, once.
  for (const hoursAgo of [2, 1]) {
    change({ startedAt: new Date(Date.now() - hoursAgo * HOUR).toISOString() });
    await desk().tick();
    now += DAY;
    await desk().tick();
  }
  assert.equal(started, 3);
  assert.equal((await desk().view()).waiting?.hold, "failed");
  assert.deepEqual(
    told.map((news) => (news.kind === "failed" ? news.again : news.kind)),
    ["will", true, false],
  );
  assert.deepEqual(withdrawn, ["card-1", "card-2"]);
});

test("off, postponed and what needs Hermes do not install, and each says why", async () => {
  await desk().tick();
  const put = await desk().postpone(OWNER);
  assert.equal(put.waiting?.postponed, true);
  assert.deepEqual(withdrawn, ["card-1"]);
  now += 2 * HOUR;
  await desk().tick();
  assert.equal(started, 0, "postponed");

  const off = await desk().setAutomatic(OWNER, false);
  assert.equal(off.waiting?.hold, "off");
  now += 30 * DAY;
  channel = seal("0.0.8");
  await desk().tick();
  assert.equal(started, 0, "off");
  assert.deepEqual(kinds(), ["will"]);

  await desk().setAutomatic(OWNER, true);
  const readHermes = async () => ({ version: "0.9.0", shared: false });
  await desk({ readHermes }).tick();
  await assert.rejects(desk({ readHermes }).install(OWNER), UpdateRefused);
  assert.equal(started, 0, "needs Hermes");
  assert.deepEqual(kinds(), ["will", "needs"]);

  await desk().install(OWNER);
  assert.equal(started, 1);
  assert.deepEqual(
    (await records()).map(({ by, kind }) => `${by} ${kind}`),
    ["person postponed", "person automatic", "person automatic", "person asked"],
  );
});

test("an old signed release and an unsigned one hide nothing seen before", async () => {
  channel = seal("0.0.9");
  const first = channel;
  await desk().check();
  channel = seal("0.0.8");
  const replayed = await desk().check();
  assert.equal(replayed.problem, "older");
  assert.equal(replayed.waiting?.version, "0.0.9");
  const other = generateKeyPairSync("ed25519");
  const refused = await desk({ keys: [keyLine(other.publicKey)] }).check();
  assert.equal(refused.problem, "refused");
  assert.equal(refused.waiting, null, "a release whose key is gone does not wait");

  // The channel stands still: owners learn of it, once.
  channel = first;
  now += 130 * DAY;
  await desk({ way: () => "noService" }).tick();
  await desk({ way: () => "noService" }).tick();
  assert.equal(kinds().filter((kind) => kind === "quiet").length, 1);
});

test("without a built-in key nothing is asked, told or installed", async () => {
  const fetcher = () => assert.fail("nothing may be asked");
  const closed = desk({ keys: [], fetcher });
  closed.start();
  assert.equal((await closed.view()).setUp, false);
  await assert.rejects(closed.check(), UpdateRefused);
  await assert.rejects(closed.install(OWNER), UpdateRefused);
  closed.stop();
});
