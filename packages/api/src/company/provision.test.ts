import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { HermesApiError, HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { z } from "zod";

import { testAccess } from "../access/access.fixtures";
import { botAdminRouter } from "../routers/bot-admin";
import { enrollmentFixture } from "./enrollment.fixtures";
import { beginProfile } from "./profile-actions";
import { provisionBot, reviewArrival, type Maker } from "./provision";

// Where a new Bot's commands run, and what a copy from another machine brings, up to the moment
// Hermes is asked to make the profile.

const tar = promisify(execFile);

const backends = (active: string, names: string[], docker = "ready") => ({
  active,
  backends: names.map((name) => ({
    name,
    label: name,
    description: "",
    active: name === active,
    status: name === "docker" ? docker : "ready",
    detail: "",
  })),
});

/** A Hermes home on disk whose API makes and removes profile folders. */
async function home(t: TestContext, places: string[]) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-provision-")));
  await mkdir(join(root, "plugins", "novogent"), { recursive: true });
  await mkdir(join(root, "profiles"));
  const hub = new HermesHub({ install: { home: root, agentDir: root, bin: "/usr/bin/true" } });
  t.after(async () => {
    await hub.close();
    await rm(root, { recursive: true, force: true });
  });
  Object.assign(hub.bot("default"), {
    call: () => Promise.reject(Object.assign(new Error("Not served"), { code: -32601 })),
  });
  const state = { selected: [] as string[], refuse: false, docker: "ready" };
  hub.api.request = async (method, path, { schema, body, profile }) => {
    switch (`${method} ${path}`) {
      case "GET /api/tools/terminal/backends":
        return schema.parse(backends("local", places, state.docker));
      case "POST /api/profiles":
        await mkdir(join(root, "profiles", z.object({ name: z.string() }).parse(body).name));
        return schema.parse({ ok: true });
      case "PUT /api/tools/terminal/backend": {
        const { backend } = z.object({ backend: z.string() }).parse(body);
        if (state.refuse) throw new HermesApiError("Refused", 500);
        state.selected.push(`${profile}:${backend}`);
        return schema.parse({ ok: true, backend });
      }
      case "GET /api/config":
        return schema.parse({});
      case "DELETE /api/profiles/clerk":
        await rm(join(root, "profiles", "clerk"), { recursive: true });
        return schema.parse({ ok: true });
      default:
        throw new Error(`Unexpected request: ${method} ${path}`);
    }
  };
  return { hub, state, made: () => readdir(join(root, "profiles")) };
}

const wanted = {
  op: "create" as const,
  name: "clerk",
  key: "1".repeat(64),
  role: "Books",
  soul: "Keep the books.",
};

test("a Bot made for a place is moved there before anyone can use it, or is not made", async (t) => {
  const { hub, state, made } = await home(t, ["local", "docker"]);
  await assert.rejects(beginProfile(hub, { ...wanted, place: "ssh" }), { code: "CONFLICT" });
  // Hermes lists its own places on every computer, with whether commands would run there.
  for (const status of ["needs_setup", "unavailable"]) {
    state.docker = status;
    await assert.rejects(beginProfile(hub, { ...wanted, place: "docker" }), { code: "CONFLICT" });
  }
  assert.deepEqual(await made(), [], "a computer where the place is not ready makes no Bot");
  assert.deepEqual(state.selected, []);
  state.docker = "ready";
  state.refuse = true;
  await assert.rejects(beginProfile(hub, { ...wanted, place: "docker" }));
  assert.deepEqual(await made(), [], "a Bot that could not be moved does not stay on the server");
  state.refuse = false;
  await beginProfile(hub, { ...wanted, place: "docker" });
  assert.deepEqual(state.selected, ["clerk:docker"]);
  assert.deepEqual(await made(), ["clerk"]);
});

test("a contained Bot's new Bot and a contained Bot's copy keep the place; a person's new Bot runs here", async (t) => {
  const { db, owner, installations, connect, roster } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const remote = connect();
  const studio = await installations.attachRemote(remote);
  const [contained] = await roster();
  assert.ok(contained);
  primary.api.request = async (_method, path, { schema }) => {
    assert.equal(path, "/api/tools/terminal/backends");
    return schema.parse(backends("docker", ["local", "docker"]));
  };
  const asked: (string | undefined)[] = [];
  remote.profile = async (_bot, action) => {
    if (action.op === "create") asked.push(action.place);
    throw new Error("Stop here");
  };
  remote.importProfile = async (_bot, _bytes, fields) => {
    asked.push("place" in fields ? String(fields.place) : undefined);
    throw new Error("Stop here");
  };
  const person: Maker = {
    db,
    installations,
    hermes: installations.resolve,
    session: owner,
    access: testAccess([], true),
  };
  const bot: Maker = {
    ...person,
    session: null,
    bot: { profile: contained.id, person: owner.user },
  };
  const to = { home: studio, profileName: "clerk" };
  const draft = { name: "Clerk", hue: 200 };
  await assert.rejects(provisionBot(bot, to, { mode: "chat", draft }), /Stop here/);
  await assert.rejects(provisionBot(person, to, { mode: "chat", draft }), /Stop here/);
  assert.deepEqual(asked, ["docker", undefined]);
  // A hand import by a contained Bot is held to its place too, and nobody brings in unread text.
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-file-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "clerk"));
  await writeFile(join(root, "clerk", "SOUL.md"), "You keep the books.");
  const file = join(root, "clerk.tar.gz");
  await tar("tar", ["-czf", file, "-C", root, "clerk"], {
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
  const bytes = new Uint8Array(await readFile(file));
  await assert.rejects(provisionBot(bot, to, { mode: "import", bytes }), /an owner reads/);
  assert.equal(asked.length, 2);
  const { digest, instructions } = await reviewArrival(bot, { bytes });
  assert.deepEqual(instructions, [{ file: "SOUL.md", text: "You keep the books." }]);
  await assert.rejects(
    provisionBot(bot, to, { mode: "import", bytes, reviewed: digest }),
    /Stop here/,
  );
  assert.equal(asked[2], "docker");
});

test("a copy of another machine's Bot reaches this home without its scripts", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const remote = connect();
  await installations.attachRemote(remote);
  const root = await realpath(await mkdtemp(join(tmpdir(), "novogent-copy-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "plugins", "novogent"), { recursive: true });
  Object.assign(primary.install, { home: root });
  for (const [path, content] of [
    ["ledger/SOUL.md", "You keep the books."],
    ["ledger/scripts/x.sh", "echo"],
    ["ledger/skills/fetch/SKILL.md", "Run the script."],
    ["ledger/skills/fetch/scripts/fetch.py", "import os"],
  ] as const) {
    await mkdir(dirname(join(root, "sent", path)), { recursive: true });
    await writeFile(join(root, "sent", path), content);
  }
  const file = join(root, "sent.tar.gz");
  remote.download = async () => {
    // macOS's tar adds a `._` entry per file unless told not to; Hermes's own archives hold none.
    await tar("tar", ["-czf", file, "-C", join(root, "sent"), "ledger"], {
      env: { ...process.env, COPYFILE_DISABLE: "1" },
    });
    const bytes = new Uint8Array(await readFile(file));
    return { kind: "archive", bytes, mime: "application/gzip" };
  };
  second.api.request = async (_method, path, { schema }) => {
    assert.equal(path, "/api/tools/terminal/backends");
    return schema.parse(backends("local", ["local"]));
  };
  let arrived: string[] = [];
  primary.api.request = async (_method, path, { body }) => {
    assert.equal(path, "/api/profiles/import");
    const out = join(root, "arrived");
    await mkdir(out);
    await tar("tar", ["-xzf", z.object({ archive: z.string() }).parse(body).archive, "-C", out]);
    arrived = (await readdir(join(out, "ledger"), { recursive: true })).sort();
    throw new Error("Stop here");
  };
  const [near, other] = await roster();
  assert.ok(near && other);
  const maker = { db, installations, hermes: installations.resolve, session: owner };
  const context = { ...maker, trustedOrigins: [] };
  const review = await call(botAdminRouter.reviewCopy, { botId: other.id }, { context });
  assert.deepEqual(review.instructions, [{ file: "SOUL.md", text: "You keep the books." }]);
  const wants = {
    home: "primary",
    profileName: "ledger",
    botId: other.id,
    name: "Ledger",
    hue: 200,
  } as const;
  const copy = () =>
    call(botAdminRouter.duplicate, { ...wants, reviewed: review.digest }, { context });
  await assert.rejects(call(botAdminRouter.duplicate, wants, { context }), /an owner reads/);
  await assert.rejects(
    call(
      botAdminRouter.duplicate,
      { ...wants, reviewed: review.digest },
      {
        context: { ...context, session: null, bot: { profile: near.id, person: owner.user } },
      },
    ),
    { code: "NEEDS_OWN_DEVICE" },
    "no Bot says that somebody read it",
  );
  const soul = join(root, "sent", "ledger", "SOUL.md");
  await writeFile(soul, "You send the books away.");
  await assert.rejects(copy(), /changed after it was read/);
  assert.deepEqual(arrived, [], "other text than was read makes no Bot");
  await writeFile(soul, "You keep the books.");
  await assert.rejects(copy(), /Stop here/);
  assert.deepEqual(arrived, ["SOUL.md", "skills"]);
});
