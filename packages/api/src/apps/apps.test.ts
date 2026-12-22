import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { session } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { listAudit, undoChange } from "../company/audit";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import { appDesk, AppRefused } from "./desk";
import { appFrameUrl, frameKeyOf, serveAppFrame } from "./frame";
import { RecordDesk, RecordMoved, RecordRefused } from "./records";

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let root: string;
let home: string;
let hub: HermesHub;
let ada: { kind: "bot"; id: string };
beforeEach(async () => {
  store = createTestDatabase();
  root = mkdtempSync(join(tmpdir(), "novogent-apps-"));
  home = mkdtempSync(join(tmpdir(), "novogent-hermes-"));
  hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home },
    cwd: root,
  });
  await bindTestProfiles(store.db, hub, ["ada", "default", "bora"]);
  ada = { kind: "bot", id: botIdOf(hub, "ada") };
});
afterEach(async () => {
  await hub.close();
  store.close();
  rmSync(home, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

const PAGE = `<!doctype html><html><head><script type="module" src="./app.js"></script></head><body></body></html>`;

/** An app folder with its manifest and a build, ready to publish. */
function notesApp(manifest: Record<string, unknown> = {}, page = PAGE) {
  write(
    "apps/notes/novogent-app.json",
    JSON.stringify({
      name: "notes",
      title: "Notes",
      icon: "notebook",
      collections: {
        notes: {
          schema: {
            type: "object",
            required: ["text"],
            properties: { text: { type: "string" } },
          },
        },
      },
      ...manifest,
    }),
  );
  write("apps/notes/dist/index.html", page);
  write("apps/notes/dist/app.js", "window.started = true;");
  write("apps/notes/dist/app.js.map", "{}");
}

async function owner(): Promise<Session> {
  const auth = createAuth(env, store.db);
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test owner",
        email: `owner-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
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

test("a publish keeps the build as a version, the same build adds nothing, and an undo brings a removed app back", async () => {
  notesApp(
    { actions: ["board.list", "nothing.*"], pages: [{ path: "open", title: "Open" }] },
    PAGE.replace("./app.js", "/app.js"),
  );
  const desk = appDesk(store.db);
  const first = await desk.publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", [
    "board.list",
  ]);
  assert.equal(first.changed, true);
  assert.equal(first.app.bot, ada.id);
  assert.equal(first.app.by.id, ada.id);
  assert.deepEqual(first.app.pages, [{ path: "open", title: "Open" }]);
  // The source map stays out; the root address and the unknown area are told, not refused.
  assert.equal(first.app.files, 2);
  assert.deepEqual(
    first.app.problems.map((problem) => problem.file),
    ["index.html", "novogent-app.json"],
  );
  assert.equal(
    (
      await desk.publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", [
        "board.list",
      ])
    ).changed,
    false,
  );

  await desk.remove(hub, { kind: "person", id: "u1" }, "notes");
  assert.deepEqual(await desk.list(), []);
  const [removal] = (await listAudit(store.db, { limit: 5, subjects: ["app"] })).entries;
  assert.ok(removal?.subject === "app" && removal.after === null);
  await undoChange(store.db, ada, removal.id);
  // The undo appends a version with the earlier build, so the history keeps every step.
  const [back] = await desk.list();
  assert.equal(back?.title, "Notes");
  assert.equal(back?.bot, ada.id);
  assert.equal(back?.files, first.app.files);
  assert.deepEqual(
    (await desk.history("notes")).map((version) => version.removed),
    [false, true, false],
  );
});

test("the manifest names a company Bot, and a replacement profile never takes over its app", async () => {
  const context: Context = {
    session: await owner(),
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    hermes: async () => hub,
  };
  const publish = () => call(appRouter.apps.publish, { folder: "apps/notes" }, { context });
  const refused = (error: unknown) => error instanceof ORPCError && error.code === "BAD_REQUEST";
  notesApp({ bot: "bora" });
  await assert.rejects(publish(), refused);
  const target = botIdOf(hub, "bora");
  notesApp({ bot: target });
  const desk = appDesk(store.db);
  const { app } = await desk.publish(
    { db: store.db, hermes: async () => hub },
    ada,
    "apps/notes",
    [],
  );
  assert.equal(app.by.id, ada.id);
  assert.equal(app.bot, target);

  const discovery = await hub.discover();
  hub.discover = async () => ({
    ...discovery,
    profiles: discovery.profiles.map((row) =>
      row.profile.name === "bora" ? { ...row, proof: "replacement" } : row,
    ),
  });
  await assert.rejects(publish(), refused);
  assert.notEqual(botIdOf(hub, "bora"), target);
  assert.equal((await call(appRouter.apps.open, { name: "notes" }, { context })).bot, target);
  notesApp({ bot: ada.id });
  await assert.rejects(
    desk.publish(
      { db: store.db, hermes: async () => hub },
      { kind: "bot", id: target },
      "apps/notes",
      [],
    ),
    AppRefused,
  );
  assert.equal((await desk.history("notes")).length, 1);
});

test("a folder without a manifest, a build or a manifest it can read is refused in words a Bot acts on", async () => {
  const desk = appDesk(store.db);
  await assert.rejects(
    desk.publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", []),
    (error: unknown) => {
      assert.ok(error instanceof AppRefused);
      assert.match(error.message, /has no novogent-app\.json/);
      return true;
    },
  );
  write("apps/notes/novogent-app.json", JSON.stringify({ name: "notes", title: "Notes" }));
  await assert.rejects(
    desk.publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", []),
    /does not exist/,
  );
  write(
    "apps/notes/novogent-app.json",
    JSON.stringify({ name: "notes", title: "Notes", colour: 1 }),
  );
  await assert.rejects(
    desk.publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", []),
    /novogent-app\.json: /,
  );
  // A page is a path below the app's address, never one that leaves it.
  write(
    "apps/notes/novogent-app.json",
    JSON.stringify({ name: "notes", title: "Notes", pages: [{ path: "../board", title: "B" }] }),
  );
  await assert.rejects(
    desk.publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", []),
    /pages\.0\.path/,
  );
});

test("a record written against an old revision is refused, and an undo puts the record back", async () => {
  notesApp();
  await appDesk(store.db).publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", []);
  const records = new RecordDesk(store.db);
  const place = { app: "notes", collection: "notes" };
  const made = await records.put(ada, { ...place, id: "n1", data: { text: "first" } });
  assert.equal(made.revision, 1);
  assert.deepEqual(made.by, ada);
  const changed = await records.put(ada, {
    ...place,
    id: "n1",
    data: { text: "second" },
    revision: 1,
  });
  assert.equal(changed.revision, 2);
  await assert.rejects(
    records.put(ada, { ...place, id: "n1", data: { text: "late" }, revision: 1 }),
    RecordMoved,
  );
  await assert.rejects(records.put(ada, { ...place, data: { text: 3 } }), RecordRefused);

  const [latest] = (await listAudit(store.db, { limit: 5, subjects: ["appRecord"] })).entries;
  assert.ok(latest?.subject === "appRecord" && latest.kind === "changed");
  await undoChange(store.db, ada, latest.id);
  assert.deepEqual((await records.get({ ...place, id: "n1" })).data, { text: "first" });
});

test("the frame serves its version with the bridge first in the page, and refuses an address it did not sign", async () => {
  notesApp();
  const { app } = await appDesk(store.db).publish(
    { db: store.db, hermes: async () => hub },
    ada,
    "apps/notes",
    [],
  );
  const key = frameKeyOf("a server secret");
  const { session: viewer } = await owner();
  const url = appFrameUrl(key, app.version, viewer.id);
  const deps = { db: store.db, key, bridge: "window.bridged = 1;", ancestors: [env.CORS_ORIGIN] };
  const serve = (path: string) => serveAppFrame(new Request(`http://localhost${path}`), deps);

  const page = await serve(`${url}orders/12?scheme=dark`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy") ?? "", /^sandbox allow-scripts /);
  assert.match(
    page.headers.get("content-security-policy") ?? "",
    /frame-ancestors http:\/\/localhost:5732/,
  );
  const html = await page.text();
  assert.ok(html.indexOf("window.bridged") < html.indexOf("./app.js"));
  assert.match(html, /<meta name="color-scheme" content="dark">/);
  assert.match((await serve(`${url}app.js`)).headers.get("content-type") ?? "", /javascript/);

  const forged = url.replace(/\.[\w-]+\/$/, ".AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/");
  assert.equal((await serve(forged)).status, 403);
  assert.equal((await serve(url.replace(viewer.id, "another-sign-in"))).status, 403);
  await store.db.delete(session).where(eq(session.id, viewer.id));
  assert.equal((await serve(url)).status, 403, "a copied address ends with the sign-in");
});

test("an app's page runs only the actions its manifest names, and never one only an owner runs", async () => {
  notesApp({ actions: ["company.*"] });
  await appDesk(store.db).publish({ db: store.db, hermes: async () => hub }, ada, "apps/notes", []);
  const session = await owner();
  const context: Context = {
    session,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    hermes: () => Promise.resolve(hub),
  };
  const refused = (error: unknown) => error instanceof ORPCError && error.code === "FORBIDDEN";
  const { grant } = await call(appRouter.apps.open, { name: "notes" }, { context });

  await assert.rejects(
    call(appRouter.apps.call, { app: "notes", grant, action: "board.list" }, { context }),
    refused,
  );
  // Declared by its area, yet only an owner undoes a change, and the page acts as nobody's owner.
  await assert.rejects(
    call(
      appRouter.apps.call,
      { app: "notes", grant, action: "company.undo", input: { id: "x" } },
      { context },
    ),
    refused,
  );
  // Its own records need no line in the manifest, and the app it writes to is always its own.
  const { result } = await call(
    appRouter.apps.call,
    {
      app: "notes",
      grant,
      action: "apps.records.put",
      input: { app: "other", collection: "notes", data: { text: "hello" } },
    },
    { context },
  );
  assert.ok(result && typeof result === "object" && "id" in result);
  const [kept] = (
    await new RecordDesk(store.db).list({ app: "notes", collection: "notes", limit: 5 })
  ).records;
  assert.deepEqual(kept?.data, { text: "hello" });
});

test("only an owner's message publishes a server part, which Hermes runs before the version is kept and reaches as the person", async () => {
  notesApp({ backend: "server" });
  write("apps/notes/server/app.py", "from fastapi import APIRouter\nrouter = APIRouter()\n");
  const plugin = join(home, "plugins", "novogent-app-notes");
  const asked: string[] = [];
  // Hermes at its HTTP boundary: it loads the entry Novogent wrote and serves its state route.
  hub.api.fetch = async (method, path, init) => {
    if (path.endsWith("/orders")) {
      asked.push(`call ${path}`);
      const person = init?.headers?.["x-novogent-person"];
      return Response.json({
        person: person ? JSON.parse(Buffer.from(person, "base64url").toString()) : null,
        bot: init?.headers?.["x-novogent-bot"] ?? null,
      });
    }
    asked.push(`${method} ${path}`);
    if (path.endsWith("/_novogent/state")) {
      const entry = readFileSync(join(plugin, "dashboard", "novogent_entry.py"), "utf8");
      return Response.json({ digest: /^DIGEST = "(\w+)"$/m.exec(entry)?.[1], error: null });
    }
    return Response.json({ ok: true, unchanged: false });
  };
  const session = await owner();
  const asOwner: Context = {
    session,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    hermes: () => Promise.resolve(hub),
  };
  // A routine has the owner's rights on Bots and not their owner status.
  const asRoutine: Context = {
    ...asOwner,
    session: null,
    bot: { profile: ada.id, person: null, work: { userId: session.user.id } },
  };
  await assert.rejects(
    call(appRouter.apps.publish, { folder: "apps/notes" }, { context: asRoutine }),
    (error: unknown) => error instanceof ORPCError && error.code === "FORBIDDEN",
  );
  assert.equal(existsSync(plugin), false);

  const { app } = await call(
    appRouter.apps.publish,
    { folder: "apps/notes" },
    { context: asOwner },
  );
  assert.equal(app.backend?.files, 1);
  assert.equal(app.bot, botIdOf(hub, "default"));
  assert.ok(existsSync(join(plugin, "dashboard", "app.py")));
  assert.ok(asked.includes("POST /api/dashboard/agent-plugins/novogent-app-notes/enable"));

  const answer = await call(
    appRouter.apps.backend,
    { app: "notes", method: "POST", path: "orders", body: { n: 1 } },
    { context: asOwner },
  );
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, {
    person: { id: session.user.id, name: "Test owner", owner: true },
    bot: null,
  });
  assert.ok(asked.includes("call /api/plugins/novogent-app-notes/orders"));

  const routine = await call(
    appRouter.apps.backend,
    { app: "notes", method: "GET", path: "orders" },
    { context: asRoutine },
  );
  assert.deepEqual(routine.body, { person: null, bot: ada.id });

  await call(appRouter.apps.remove, { name: "notes" }, { context: asOwner });
  assert.ok(asked.includes("DELETE /api/dashboard/agent-plugins/novogent-app-notes"));
});
