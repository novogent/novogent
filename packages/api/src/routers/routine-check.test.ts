import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { userAppearance } from "@novogent/db/schema/appearance";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { testGrant, testPerson } from "../access/access.fixtures";
import { authorityOf, standingBehind } from "../access/authority";
import { writeTimeZone } from "../company/appearance";
import { serverZone } from "../company/clock";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { startNotifications, type Notifier } from "../push/notifier";
import { routinesRouter } from "./routines";

// Who may put a program of the server before a routine (ADR-029).

let store: TestDatabase;
let notifier: Notifier;
let root: string;
let hub: HermesHub;
let ada: string;
let owner: Session;
let member: Session;
let place: string;
let job: Record<string, unknown> | null;

const updates = z.object({ updates: z.record(z.string(), z.unknown()) });

beforeEach(async () => {
  store = createTestDatabase();
  notifier = startNotifications({
    db: store.db,
    hermes: () => Promise.reject(new Error("The watcher is a stand-in here")),
    compose: () => null,
    subject: "https://novogent.test",
    watch: async () => ({ stop() {} }),
  });
  root = await mkdtemp(join(tmpdir(), "novogent-routine-check-"));
  await mkdir(join(root, "work", "bin"), { recursive: true });
  await writeFile(join(root, "work", "bin", "gate.sh"), "echo ready\n");
  hub = new HermesHub({
    install: { home: root, agentDir: "unused", bin: "unused" },
    cwd: join(root, "work"),
  });
  place = "local";
  job = null;
  hub.api.request = async (method, path, input) => {
    const answer = () => {
      switch (`${method} ${path}`) {
        case "GET /api/profiles":
          return { profiles: [{ name: "ada", path: join(root, "ada") }] };
        case "GET /api/tools/terminal/backends":
          return {
            active: place,
            backends: ["local", "docker"].map((name) => ({
              name,
              label: name,
              description: "",
              active: name === place,
              status: "ready",
              detail: "",
            })),
          };
        case "GET /api/cron/jobs":
          return job ? [job] : [];
        case "POST /api/cron/jobs":
          job = {
            ...z.record(z.string(), z.unknown()).parse(input.body),
            id: "job1",
            profile: "ada",
            schedule: { kind: "cron", expr: "0 9 * * *" },
          };
          return job;
        case "PUT /api/cron/jobs/job1": {
          const { schedule: _, ...fields } = updates.parse(input.body).updates;
          job = { ...job, ...fields };
          return job;
        }
        default:
          throw new Error(`Unexpected request: ${method} ${path}`);
      }
    };
    return input.schema.parse(answer());
  };
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  owner = await testPerson(store.db, "owner", { owner: true, on: [ada] });
  member = await testPerson(store.db, "member");
  await testGrant(store.db, "member", ada, "message", "assign");
});
afterEach(async () => {
  notifier.stop();
  await hub.close();
  store.close();
  await rm(root, { recursive: true, force: true });
});

const as = (session: Session): { context: Context } => ({
  context: { session, db: store.db, trustedOrigins: [], hermes: async () => hub },
});
/** The Bot itself, in a turn the owner started. */
const asBot = (): { context: Context } => ({
  context: {
    session: null,
    bot: { profile: ada, person: owner.user },
    db: store.db,
    trustedOrigins: [],
    hermes: async () => hub,
  },
});
const code = (run: Promise<unknown>) =>
  run.then(
    () => "allowed",
    (error: unknown) => {
      if (error instanceof ORPCError) return String(error.code);
      throw error;
    },
  );

const check = { file: "bin/gate.sh" };
const fields = () => ({
  botId: ada,
  name: "Orders",
  when: { kind: "every", minutes: 60 } as const,
  from: { kind: "own", instruction: "Look at the orders." } as const,
});
const routine = () => ({ botId: ada, routineId: "job1" });
const runsFor = () => authorityOf(store.db, { kind: "routine", ...routine() });

test("a member's routine takes no program of the server, from its first save or a later one", async () => {
  const made = await call(routinesRouter.create, { ...fields(), check } as never, as(member));
  assert.equal(made.check, null);
  assert.equal(job?.script, undefined);
  assert.equal(
    await code(call(routinesRouter.update, { ...routine(), check } as never, as(member))),
    "BAD_REQUEST",
  );
  assert.equal(
    await code(call(routinesRouter.setCheck, { ...routine(), check }, as(member))),
    "FORBIDDEN",
  );
  await assert.rejects(readdir(join(root, "ada", "scripts")));
});

test("an owner sets the check, the runs stay the member's, and the member may take it away", async () => {
  await call(routinesRouter.create, fields(), as(member));
  const checked = await call(routinesRouter.setCheck, { ...routine(), check }, as(owner));
  assert.deepEqual(checked.check, {
    file: "bin/gate.sh",
    args: [],
    managed: true,
    changed: false,
  });
  assert.equal(await runsFor(), "member");
  const renamed = await call(routinesRouter.update, { ...routine(), name: "Stock" }, as(member));
  assert.equal(renamed.check?.file, "bin/gate.sh");
  const cleared = await call(routinesRouter.update, { ...routine(), check: null }, as(member));
  assert.equal(cleared.check, null);
  assert.deepEqual(await readdir(join(root, "ada", "scripts")), []);
});

test("a routine set up without a time zone runs on the company's clock, not the asking person's", async () => {
  const zone = async (session: { context: Context }, extra = {}) => {
    await call(routinesRouter.create, { ...fields(), ...extra }, session);
    return job?.timezone;
  };
  assert.equal(await zone(asBot()), serverZone(), "the server's until the owner picks one");
  await store.db
    .insert(userAppearance)
    .values({ userId: "owner", deviceTimeZone: "America/New_York" });
  await writeTimeZone(store.db, "owner", "Europe/Istanbul");
  assert.equal(await zone(asBot()), "Europe/Istanbul");
  assert.equal(await zone(as(member)), "Europe/Istanbul");
  assert.equal(await zone(asBot(), { timezone: "Asia/Tokyo" }), "Asia/Tokyo");
});

test("a Bot in an owner's turn sets a check only while its own commands run on the server", async () => {
  await call(routinesRouter.create, fields(), as(owner));
  place = "docker";
  assert.equal(
    await code(call(routinesRouter.setCheck, { ...routine(), check }, asBot())),
    "NEEDS_OWN_DEVICE",
  );
  assert.equal(job?.script, undefined);
  place = "local";
  assert.equal(
    await code(call(routinesRouter.setCheck, { ...routine(), check }, asBot())),
    "allowed",
  );
});

test("a routine that waits for changes has a script of its own, and gives it up with the choice", async () => {
  const written = () => readdir(join(root, "ada", "scripts"));
  const wait = (fields: object) =>
    call(routinesRouter.update, { ...routine(), ...fields }, as(member));
  const made = await call(
    routinesRouter.create,
    { ...fields(), onlyAfterChanges: true },
    as(member),
  );
  assert.equal(made.onlyAfterChanges, true);
  assert.equal(made.check, null);
  assert.deepEqual(await written(), [job?.script]);

  assert.equal((await wait({ onlyAfterChanges: false })).onlyAfterChanges, false);
  assert.deepEqual(await written(), []);
  await wait({ onlyAfterChanges: true });
  assert.equal((await wait({ watch: "https://shop.test/prices" })).onlyAfterChanges, false);
  assert.deepEqual(await written(), []);
});

test("a routine with a check does not wait for changes besides", async () => {
  await call(routinesRouter.create, fields(), as(owner));
  await call(routinesRouter.setCheck, { ...routine(), check }, as(owner));
  const wait = { ...routine(), onlyAfterChanges: true };
  assert.equal(await code(call(routinesRouter.update, wait, as(member))), "ROUTINE_REFUSED");
  const swapped = await call(routinesRouter.update, { ...wait, check: null }, as(member));
  assert.equal(swapped.onlyAfterChanges, true);
  assert.equal((await readdir(join(root, "ada", "scripts"))).length, 1);
});

test("a routine that waits for mail reads back as set, says what came in, and gives its script up", async () => {
  const startsWhen = {
    kind: "mail" as const,
    from: ["kaya.test"],
    condition: "an invoice",
  };
  const often = { ...fields(), when: { kind: "every", minutes: 10 } as const, startsWhen };
  // A look costs no model, so a Bot may set one that looks this often.
  const made = await call(routinesRouter.create, often, asBot());
  assert.deepEqual(made.startsWhen, { ...startsWhen, about: [], perHour: 6 });
  assert.equal(made.check, null);
  const scripts = join(root, "ada", "scripts");
  const script = String(job?.script);
  const kept = { id: 1, at: 100, event: "mail", outcome: "started", reason: null, times: 1 };
  await writeFile(
    join(scripts, script.replace(".py", ".json")),
    JSON.stringify({ calls: [kept], trouble: { cause: "signIn", times: 2, at: 100 }, seen: ["x"] }),
  );
  const { calls } = await call(routinesRouter.calls, routine(), as(member));
  assert.deepEqual(
    calls.map(({ start, outcome, at }) => [start, outcome, at]),
    [["mail", "started", 100_000]],
  );
  const same = await call(routinesRouter.update, { ...routine(), startsWhen }, as(member));
  assert.equal(same.startTrouble?.times, 2);
  assert.equal(job?.script, script);

  assert.equal(
    await code(
      call(
        routinesRouter.update,
        { ...routine(), startsWhen, watch: "https://shop.test/prices" },
        as(member),
      ),
    ),
    "ROUTINE_REFUSED",
  );
  const alone = await call(routinesRouter.update, { ...routine(), startsWhen: null }, as(member));
  assert.equal(alone.startsWhen, null);
  assert.deepEqual(await readdir(scripts), []);
});

test("a Bot's routine runs no more often than every 15 minutes, a person's as often as they like", async () => {
  const often = { kind: "every", minutes: 5 } as const;
  const create = { ...fields(), when: often };
  await assert.rejects(
    call(routinesRouter.create, create, asBot()),
    /no more often than every 15 minutes/,
  );
  assert.equal(job, null);
  const page = { ...create, watch: "https://shop.test/prices" };
  assert.equal(await code(call(routinesRouter.create, page, asBot())), "allowed");
  assert.equal(await code(call(routinesRouter.create, create, as(owner))), "allowed");

  await call(routinesRouter.create, fields(), as(owner));
  const shorten = { ...routine(), when: often };
  assert.equal(await code(call(routinesRouter.update, shorten, asBot())), "ROUTINE_REFUSED");
  assert.equal(await code(call(routinesRouter.update, shorten, as(owner))), "allowed");
});

test("a routine watches a web page from its first save, and null watches none", async () => {
  const page = "https://shop.test/prices";
  const made = await call(routinesRouter.create, { ...fields(), watch: page }, as(member));
  assert.equal(made.watch, page);
  assert.equal(job?.monitor_url, page);
  const cleared = await call(routinesRouter.update, { ...routine(), watch: null }, as(member));
  assert.equal(cleared.watch, null);
  assert.equal(
    await code(
      call(routinesRouter.create, { ...fields(), watch: "file:///etc/hosts" }, as(member)),
    ),
    "BAD_REQUEST",
  );
});

/** The Bot in a run that works for the owner; `outside`: a webhook started it. */
const asRun = (outside?: true): { context: Context } => ({
  context: {
    ...asBot().context,
    bot: { profile: ada, person: null, work: { userId: "owner", ...(outside ? { outside } : {}) } },
  },
});

test("a routine that a run of outside words makes keeps their mark", async () => {
  await call(routinesRouter.create, fields(), asRun(true));
  assert.deepEqual(await standingBehind(store.db, { kind: "routine", ...routine() }), {
    userId: "owner",
    outside: true,
  });
});

test("a run changes no routine somebody else stands behind, and a person's turn takes it over", async () => {
  await call(routinesRouter.create, fields(), as(member));
  const run = asRun();
  const words = { ...routine(), instruction: "Look at something else." };
  assert.equal(await code(call(routinesRouter.update, words, run)), "ROUTINE_REFUSED");
  assert.equal(await runsFor(), "member");
  await call(routinesRouter.update, words, asBot());
  assert.equal(await runsFor(), "owner");
});
