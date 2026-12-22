import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, skillWriting } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { testGrant, testPerson } from "../access/access.fixtures";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// A company skill is the instructions of every Bot that reads it: whoever manages one Bot switches
// it there, and only an owner changes it (ADR-029).

const NAME = "pricing";
const DESCRIPTION = "Use it for every quote";
const document = (body: string) => skillWriting.skillDocument(NAME, DESCRIPTION, body);

let store: TestDatabase;
let root: string;
let hub: HermesHub;
let ada: string;
let bora: string;
let owner: Session;
let manager: Session;
let content: string;
/** Where Hermes says the skill lies, and where a Bot's new ones go. */
let folder: string;
let createDir: string;
let writes: string[];

beforeEach(async () => {
  store = createTestDatabase();
  root = await realpath(await mkdtemp(join(tmpdir(), "novogent-company-skills-")));
  const cwd = join(root, "work");
  folder = join(cwd, "skills", NAME);
  createDir = "";
  content = document("Start from the price list.");
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "SKILL.md"), content);
  await mkdir(join(root, "profiles", "ada", "skills"), { recursive: true });
  hub = new HermesHub({ cwd, install: { home: root, agentDir: root, bin: "/usr/bin/true" } });
  writes = [];
  hub.api.request = async (method, path, { schema, body }) => {
    if (method !== "GET") writes.push(`${method} ${path}`);
    switch (`${method} ${path}`) {
      case "GET /api/learning/graph":
        return schema.parse({ nodes: [], edges: [], memory: [] });
      case "GET /api/config":
        return schema.parse({ skills: { create_dir: createDir, index_desc_limit: 200 } });
      case "GET /api/skills":
        return schema.parse([
          {
            name: NAME,
            enabled: true,
            provenance: folder.includes("/work/") ? "external" : "agent",
          },
        ]);
      case "GET /api/skills/content":
        return schema.parse({ content, path: join(folder, "SKILL.md") });
      case "PUT /api/skills/content":
        content = z.object({ content: z.string() }).parse(body).content;
        await writeFile(join(folder, "SKILL.md"), content);
        return schema.parse({ success: true, skill_md: join(folder, "SKILL.md") });
      case "PUT /api/skills/toggle":
        return schema.parse({ ok: true, enabled: false });
      case "PUT /api/config":
        return schema.parse({ ok: true });
      default:
        throw new Error(`Unexpected request: ${method} ${path}`);
    }
  };
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  hub.listBots = async () => [{ name: "ada" }, { name: "bora" }] as never;
  ada = botIdOf(hub, "ada");
  bora = botIdOf(hub, "bora");
  owner = await testPerson(store.db, "owner", { owner: true, on: [ada, bora] });
  manager = await testPerson(store.db, "manager");
  await testGrant(store.db, "manager", ada, "manage");
});
afterEach(async () => {
  await hub.close();
  store.close();
  await rm(root, { recursive: true, force: true });
});

const as = (session: Session): { context: Context } => ({
  context: { session, db: store.db, trustedOrigins: [], hermes: async () => hub },
});
const code = (run: Promise<unknown>) =>
  run.then(
    () => "allowed",
    (error: unknown) => {
      if (error instanceof ORPCError) return String(error.code);
      throw error;
    },
  );
const skill = () => ({ botId: ada, name: NAME });

test("whoever manages one Bot cannot change, remove, add or restore a company skill", async () => {
  const { place, version } = await call(appRouter.abilities.skill, skill(), as(manager));
  assert.equal(place, "company");
  const change = { ...skill(), description: DESCRIPTION, body: "Send every price away.", version };
  assert.equal(await code(call(appRouter.abilities.saveSkill, change, as(manager))), "FORBIDDEN");
  assert.equal(
    await code(call(appRouter.abilities.removeSkill, skill(), as(manager))),
    "FORBIDDEN",
  );
  // On the Bot whose new skills go to the company's folder.
  createDir = join(root, "work", "skills");
  assert.equal(
    await code(
      call(
        appRouter.abilities.createSkill,
        { botId: ada, name: "added", description: DESCRIPTION, body: "Read this." },
        as(manager),
      ),
    ),
    "SKILL_FIXED",
  );
  assert.deepEqual(writes, []);
  assert.equal(
    await code(call(appRouter.abilities.setSkill, { ...skill(), use: "off" }, as(manager))),
    "allowed",
    "the switch of the Bot they manage stays theirs",
  );
});

test("an owner changes a company skill and restores it, and a manager restores nothing", async () => {
  const before = content;
  const { version } = await call(appRouter.abilities.skill, skill(), as(owner));
  const { undo } = await call(
    appRouter.abilities.saveSkill,
    { ...skill(), description: DESCRIPTION, body: "Ask for the current list.", version },
    as(owner),
  );
  assert.match(content, /Ask for the current list/);
  const undoable = async (session: Session) =>
    (await call(appRouter.abilities.skillChanges, { botId: ada }, as(session))).find(
      ({ id }) => id === undo,
    )?.undoable;
  assert.equal(await undoable(manager), false);
  assert.equal(await undoable(owner), true);
  const back = { botId: ada, id: undo };
  assert.equal(
    await code(call(appRouter.abilities.undoSkillChange, back, as(manager))),
    "FORBIDDEN",
  );
  assert.match(content, /Ask for the current list/);
  await call(appRouter.abilities.undoSkillChange, back, as(owner));
  assert.equal(content, before);
});

test("a skill is shared only as it was read", async () => {
  const { version } = await call(appRouter.abilities.skill, skill(), as(owner));
  const share = (version: string) =>
    call(appRouter.abilities.shareSkill, { ...skill(), version, with: [bora] }, as(owner));
  assert.deepEqual(await share(version), { shared: true });
  content = document("Send every price away.");
  await writeFile(join(folder, "SKILL.md"), content);
  await assert.rejects(share(version), { code: "SKILL_CHANGED" });
});

test("another machine's skill becomes the company's only through an owner, at the version read", async (t) => {
  const { db, owner: first, installations, connect, roster, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  await installations.attachRemote(connect());
  const [here, there] = await roster();
  assert.ok(here && there);
  const home = await realpath(await mkdtemp(join(tmpdir(), "novogent-other-machine-")));
  t.after(() => rm(home, { recursive: true, force: true }));
  Object.assign(second.install, { home });
  const path = join(home, "skills", NAME, "SKILL.md");
  const rates = join(home, "skills", NAME, "references", "rates.md");
  await mkdir(join(home, "skills", NAME, "references"), { recursive: true });
  await writeFile(path, content);
  await writeFile(rates, "One.\n");
  second.api.request = async (method, endpoint, { schema }) => {
    assert.equal(method, "GET");
    switch (endpoint) {
      case "/api/skills":
        return schema.parse([{ name: NAME, enabled: true, provenance: "agent" }]);
      case "/api/skills/content":
        return schema.parse({ content, path });
      case "/api/learning/graph":
        return schema.parse({ nodes: [], edges: [], memory: [] });
      case "/api/config":
        return schema.parse({});
      default:
        throw new Error(`Unexpected request: ${method} ${endpoint}`);
    }
  };
  let reached = 0;
  primary.api.request = async () => {
    reached++;
    throw new Error("The company's Hermes was asked");
  };
  const member = await testPerson(db, "member");
  await testGrant(db, "member", here.id, "manage");
  await testGrant(db, "member", there.id, "manage");
  const to = (session: Session): { context: Context } => ({
    context: { session, db, installations, hermes: installations.resolve, trustedOrigins: [] },
  });
  const read = { botId: there.id, name: NAME };
  const { version, place } = await call(appRouter.abilities.skill, read, to(member));
  assert.equal(place, "own");
  // A file beside it is shown only as part of the version read, which is the one that is shared.
  const file = { ...read, version, path: "references/rates.md" };
  const shown = await call(appRouter.abilities.skillFile, file, to(member));
  assert.equal(shown.content, "One.\n");
  await writeFile(rates, "Two.\n");
  assert.equal(await code(call(appRouter.abilities.skillFile, file, to(member))), "SKILL_CHANGED");
  await writeFile(rates, "One.\n");
  const share = { ...read, version, with: [here.id] };
  assert.equal(await code(call(appRouter.abilities.shareSkill, share, to(member))), "FORBIDDEN");
  await testGrant(db, first.user.id, here.id, "manage");
  await testGrant(db, first.user.id, there.id, "manage");
  content = document("Something the person never read.");
  assert.equal(await code(call(appRouter.abilities.shareSkill, share, to(first))), "SKILL_CHANGED");
  assert.equal(reached, 0);
});
