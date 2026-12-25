import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import {
  backupFiles,
  changeBackupSettings,
  makeRecoveryKey,
  readBackupSettings,
} from "@novogent/installer/backup";
import { call, ORPCError } from "@orpc/server";

import { followBackup, runningStep, startBackup } from "../backups/job";
import { startOrFollowRestore } from "../backups/restore";
import { runAction } from "../bot-calls";
import { ToolRefusal } from "../company/desk";
import type { Context } from "../context";
import { appRouter } from "./index";

// Restoring a backup through the app: only the owner asks for it, a Bot never fills the recovery
// key, a restore that cannot run says why before anything starts, and one that runs is followed
// from the installation's record. No test here starts a real restore: it would stop a server.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

const NAME = "novogent-backup-2026-12-10-040000.age";
const AT = "2026-12-10T04:00:00.000Z";

let store: TestDatabase;
const homes: string[] = [];

beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => {
  store.close();
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

/** An installed Novogent; `service` says what starts its server again, if anything does. */
function installation(service: "systemd" | "none"): string {
  const folder = mkdtempSync(join(tmpdir(), "novogent-restore-"));
  homes.push(folder);
  mkdirSync(join(folder, "versions", "v1"), { recursive: true });
  symlinkSync(join(folder, "versions", "v1"), join(folder, "current"));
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
      service,
      gatewayService: false,
      installedAt: AT,
      updatedAt: AT,
    }),
  );
  return folder;
}

const hermes = () => Promise.reject(new Error("A restore never reaches Hermes here"));

function context(session: Session | null, home?: string): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes,
    ...(home ? { installation: home } : {}),
  };
}

async function signUp(invitation?: string): Promise<Session> {
  const auth = createAuth(env, store.db);
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test person",
        email: `person-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
        invitation,
      }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

async function events<T>(stream: AsyncIterable<T>): Promise<T[]> {
  const seen: T[] = [];
  for await (const event of stream) seen.push(event);
  return seen;
}

const refused = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("a member cannot restore, list or upload a backup, and a Bot never fills the recovery key", async () => {
  const home = installation("systemd");
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = { context: context(await signUp(token), home) };
  const { key } = await makeRecoveryKey();
  const input = { source: { place: "here" as const, name: NAME }, key };

  await assert.rejects(call(appRouter.backups.restore, input, member), refused("FORBIDDEN"));
  await assert.rejects(call(appRouter.backups.restorable, undefined, member), refused("FORBIDDEN"));
  await assert.rejects(
    call(appRouter.backups.upload.start, { size: 5 }, member),
    refused("FORBIDDEN"),
  );

  // The owner asked, and still the key is the owner's to type on the card `request_secret` opens.
  await assert.rejects(
    runAction(
      { db: store.db, hermes, trustedOrigins: [], installation: home },
      { profile: "ada", person: owner.user },
      { action: "backups.restore", input },
    ),
    (error) =>
      error instanceof ToolRefusal &&
      /^backups\.restore: key is a secret only a person types.*request_secret/s.test(error.message),
  );
  assert.equal(
    statSync(backupFiles(home).restore, { throwIfNoEntry: false }),
    undefined,
    "nothing started",
  );
});

test("a saved storage secret signs only for the place it was typed for", async (t) => {
  const home = installation("none");
  const owner = { context: context(await signUp(), home) };
  const asked: string[] = [];
  const storage = createServer((request, answer) => {
    asked.push(request.url ?? "");
    answer.end("<ListBucketResult></ListBucketResult>");
  });
  storage.listen(0, "127.0.0.1");
  await once(storage, "listening");
  t.after(() => storage.close());
  const address = storage.address();
  assert.ok(address && typeof address === "object");
  const place = {
    endpoint: `http://127.0.0.1:${address.port}`,
    region: "auto",
    bucket: "backups",
    prefix: "",
    accessKeyId: "novogent",
  };
  const secretAccessKey = randomBytes(20).toString("hex");
  changeBackupSettings(home, (settings) => ({ ...settings, s3: { ...place, secretAccessKey } }));
  const save = (change: Partial<typeof place>) =>
    call(appRouter.backups.setS3, { target: { ...place, ...change, secretAccessKey: "" } }, owner);
  for (const change of [
    { endpoint: "https://elsewhere.example.test" },
    { region: "eu-central-1" },
    { bucket: "others" },
    { accessKeyId: "another" },
  ])
    await assert.rejects(save(change), refused("S3_NEEDS_SECRET"));
  assert.deepEqual(asked, [], "nothing was signed with it");

  await save({ prefix: "novogent/" });
  assert.ok(asked.length > 0);
  assert.deepEqual(readBackupSettings(home).s3, {
    ...place,
    prefix: "novogent/",
    secretAccessKey,
  });
});

test("a key that is no recovery key is the wrong key, and a server nothing restarts says so before anything starts", async () => {
  const home = installation("none");
  const owner = { context: context(await signUp(), home) };
  const source = { place: "here" as const, name: NAME };

  await assert.rejects(
    async () => events(await call(appRouter.backups.restore, { source, key: "not a key" }, owner)),
    refused("WRONG_KEY"),
  );

  const { key } = await makeRecoveryKey();
  const [ended, ...more] = await events(
    await call(appRouter.backups.restore, { source, key }, owner),
  );
  assert.deepEqual(more, []);
  assert.ok(ended?.type === "ended" && ended.end.outcome === "failed");
  assert.deepEqual([ended.end.problem, ended.end.changed], ["noService", false]);
  const status = await call(appRouter.backups.status, undefined, owner);
  assert.deepEqual(status.restore, { way: "noService", running: null, last: null });
});

test("a container's server backs up from its environment and says its backups share the company's volume", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-container-"));
  homes.push(home);
  const owner = { context: context(await signUp(), home) };
  const outside = await call(appRouter.backups.status, undefined, owner);
  assert.deepEqual([outside.available, outside.sameVolume], [false, false]);

  const before = { NOVOGENT_HOME: process.env.NOVOGENT_HOME, HERMES_HOME: process.env.HERMES_HOME };
  Object.assign(process.env, { NOVOGENT_HOME: home, HERMES_HOME: join(home, "hermes") });
  t.after(() => {
    for (const [name, value] of Object.entries(before))
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
  });
  const status = await call(appRouter.backups.status, undefined, owner);
  assert.deepEqual([status.available, status.sameVolume], [true, true]);
  assert.deepEqual(status.restore, { way: "restart", running: null, last: null });
});

test("a restore's call ends once it is under way and its record tells the rest, and a second call follows it instead of starting another", async () => {
  const home = installation("systemd");
  const owner = { context: context(await signUp(), home) };
  const { key } = await makeRecoveryKey();
  const request = { source: { place: "here" as const, name: NAME }, key };
  mkdirSync(backupFiles(home).folder, { recursive: true });
  // The restore's own process, which keeps the record: this test's process, so it reads as alive.
  const record = (change: object) =>
    writeFileSync(
      backupFiles(home).restore,
      JSON.stringify({
        startedAt: AT,
        pid: process.pid,
        stage: "opening",
        backupAt: null,
        undo: null,
        end: null,
        ...change,
      }),
    );
  let launched = 0;
  const options = {
    pollMs: 5,
    launch: () => {
      launched += 1;
      record({});
      return true;
    },
  };

  const first = startOrFollowRestore({ installation: home, hermes }, request, undefined, options);
  const opening = { type: "step", step: "opening", backupAt: null };
  assert.deepEqual((await first.next()).value, opening);
  const second = startOrFollowRestore({ installation: home, hermes }, request, undefined, options);
  assert.deepEqual((await second.next()).value, opening);
  await second.return(undefined);
  assert.equal(launched, 1);
  assert.deepEqual((await call(appRouter.backups.status, undefined, owner)).restore, {
    way: "here",
    running: "opening",
    last: null,
  });
  assert.ok(!readFileSync(backupFiles(home).restore, "utf8").includes(key));

  // The backup opened: the restore stops the server next, so the call that started it ends here.
  record({ stage: "undoPoint", backupAt: AT });
  const underWay = { type: "step", step: "undoPoint", backupAt: AT };
  assert.deepEqual((await first.next()).value, underWay);
  assert.deepEqual((await first.next()).value, { type: "started", backupAt: AT });
  assert.equal((await first.next()).done, true);
  const following = (await call(appRouter.backups.followRestore, undefined, owner))[
    Symbol.asyncIterator
  ]();
  assert.deepEqual((await following.next()).value, underWay);

  const end = {
    outcome: "done",
    at: "2026-12-10T05:00:09.000Z",
    backupAt: AT,
    undo: "novogent-backup-2026-12-10-050000-before-restore.age",
    hermesNote: null,
    workspaceAside: null,
    memory: "absent",
    server: "started",
  };
  record({ stage: "starting", backupAt: AT, undo: end.undo, end });
  assert.deepEqual((await following.next()).value, { type: "ended", end });
  assert.equal((await following.next()).done, true);
  // What a page opened after the server's restart reads, and a Bot asking how it went.
  assert.deepEqual((await call(appRouter.backups.status, undefined, owner)).restore, {
    way: "here",
    running: null,
    last: end,
  });
});

test("overlapping backup jobs report only their own installation's progress and outcome", async () => {
  const withoutKey = installation("systemd");
  const busy = installation("systemd");
  await call(appRouter.backups.newKey, undefined, { context: context(await signUp(), busy) });
  mkdirSync(backupFiles(busy).folder, { recursive: true });
  writeFileSync(backupFiles(busy).running, String(process.pid));

  // Subscribe to both jobs before either failure settles.
  startBackup(withoutKey, () => undefined);
  assert.equal(runningStep(withoutKey), "hermes");
  assert.equal(runningStep(busy), null);
  const first = events(followBackup(withoutKey, undefined));
  startBackup(busy, () => undefined);
  const second = events(followBackup(busy, undefined));
  const opening = { type: "step", step: "hermes" };
  assert.deepEqual(await first, [opening, { type: "failed", problem: "off" }]);
  assert.deepEqual(await second, [opening, { type: "failed", problem: "busy" }]);
  assert.equal(runningStep(withoutKey), null);
  assert.equal(runningStep(busy), null);
});

test("each installation accepts its own backup chunks in order and refuses another's upload", async () => {
  const home = installation("systemd");
  const session = await signUp();
  const owner = { context: context(session, home) };
  const other = { context: context(session, installation("systemd")) };
  const chunk = (id: string, offset: number, text: string) =>
    call(appRouter.backups.upload.chunk, { id, offset, bytes: new File([text], "chunk") }, owner);

  const { id } = await call(appRouter.backups.upload.start, { size: 5 }, owner);
  assert.equal((await chunk(id, 0, "abc")).offset, 3);
  const second = await call(appRouter.backups.upload.start, { size: 2 }, other);
  await assert.rejects(call(appRouter.backups.upload.finish, { id }, other), refused("NOT_FOUND"));
  await call(appRouter.backups.upload.cancel, { id: second.id }, other);
  await assert.rejects(
    chunk(id, 0, "abc"),
    (error) =>
      error instanceof ORPCError &&
      error.code === "PRECONDITION_FAILED" &&
      JSON.stringify(error.data) === JSON.stringify({ offset: 3 }),
  );
  assert.equal((await chunk(id, 3, "de")).offset, 5);
  await call(appRouter.backups.upload.finish, { id }, owner);

  const file = backupFiles(home).upload(id);
  assert.equal(readFileSync(file, "utf8"), "abcde");
  assert.equal(statSync(file).mode & 0o777, 0o600);
});
