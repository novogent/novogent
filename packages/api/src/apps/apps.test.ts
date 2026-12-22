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

import { testPerson } from "../access/access.fixtures";
import { listAudit, undoChange } from "../company/audit";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import type { AppViewer } from "./audience";
import { appDesk, AppRefused } from "./desk";
import { appFrameUrl, frameKeyOf, serveAppFrame } from "./frame";
import { hears, RecordRefused } from "./collections";
import { RecordDesk, RecordMoved } from "./records";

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

/** Whoever a test's publish is for, as their session or their account id names them. */
const asked = (userId: string | null, owner = true): AppViewer => ({
  userId,
  owner,
  shared: false,
});
const ASKER = asked(null);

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
  const asker = asked((await testPerson(store.db, "asker", { owner: true })).user.id);
  notesApp(
    { actions: ["board.list", "nothing.*"], pages: [{ path: "open", title: "Open" }] },
    PAGE.replace("./app.js", "/app.js"),
  );
  const desk = appDesk(store.db);
  const first = await desk.publish(
    { db: store.db, hermes: async () => hub },
    ada,
    { folder: "apps/notes" },
    ["board.list"],
    asker,
  );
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
      await desk.publish(
        { db: store.db, hermes: async () => hub },
        ada,
        { folder: "apps/notes" },
        ["board.list"],
        asker,
      )
    ).changed,
    false,
  );

  await desk.remove(hub, { kind: "person", id: "u1" }, "notes", asker);
  assert.deepEqual(await desk.list(asker), []);
  const [removal] = (await listAudit(store.db, { limit: 5, subjects: ["app"] })).entries;
  assert.ok(removal?.subject === "app" && removal.after === null);
  await undoChange(store.db, ada, removal.id);
  // The undo appends a version with the earlier build, so the history keeps every step.
  const [back] = await desk.list(asker);
  assert.equal(back?.title, "Notes");
  assert.equal(back?.bot, ada.id);
  assert.equal(back?.files, first.app.files);
  assert.deepEqual(
    (await desk.history("notes", asker)).map((version) => version.removed),
    [false, true, false],
  );
});

test("the manifest names a company Bot, and a replacement profile never takes over its app", async () => {
  const session = await owner();
  const asker = asked(session.user.id);
  const context: Context = {
    session,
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
    { folder: "apps/notes" },
    [],
    asker,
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
      { folder: "apps/notes" },
      [],
      asker,
    ),
    AppRefused,
  );
  assert.equal((await desk.history("notes", asker)).length, 1);
});

test("a folder without a manifest, a build or a manifest it can read is refused in words a Bot acts on", async () => {
  const desk = appDesk(store.db);
  await assert.rejects(
    desk.publish(
      { db: store.db, hermes: async () => hub },
      ada,
      { folder: "apps/notes" },
      [],
      ASKER,
    ),
    (error: unknown) => {
      assert.ok(error instanceof AppRefused);
      assert.match(error.message, /has no novogent-app\.json/);
      return true;
    },
  );
  write("apps/notes/novogent-app.json", JSON.stringify({ name: "notes", title: "Notes" }));
  await assert.rejects(
    desk.publish(
      { db: store.db, hermes: async () => hub },
      ada,
      { folder: "apps/notes" },
      [],
      ASKER,
    ),
    /does not exist/,
  );
  write(
    "apps/notes/novogent-app.json",
    JSON.stringify({ name: "notes", title: "Notes", colour: 1 }),
  );
  await assert.rejects(
    desk.publish(
      { db: store.db, hermes: async () => hub },
      ada,
      { folder: "apps/notes" },
      [],
      ASKER,
    ),
    /novogent-app\.json: /,
  );
  // A page is a path below the app's address, never one that leaves it.
  write(
    "apps/notes/novogent-app.json",
    JSON.stringify({ name: "notes", title: "Notes", pages: [{ path: "../board", title: "B" }] }),
  );
  await assert.rejects(
    desk.publish(
      { db: store.db, hermes: async () => hub },
      ada,
      { folder: "apps/notes" },
      [],
      ASKER,
    ),
    /pages\.0\.path/,
  );
});

test("a record written against an old revision is refused, and an undo puts the record back", async () => {
  notesApp();
  await appDesk(store.db).publish(
    { db: store.db, hermes: async () => hub },
    ada,
    { folder: "apps/notes" },
    [],
    ASKER,
  );
  const records = new RecordDesk(store.db, ASKER);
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
  const { user: person, session: viewer } = await owner();
  const { app } = await appDesk(store.db).publish(
    { db: store.db, hermes: async () => hub },
    ada,
    { folder: "apps/notes" },
    [],
    asked(person.id),
  );
  const key = frameKeyOf("a server secret");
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
  const session = await owner();
  await appDesk(store.db).publish(
    { db: store.db, hermes: async () => hub },
    ada,
    { folder: "apps/notes" },
    [],
    asked(session.user.id),
  );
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
    await new RecordDesk(store.db, ASKER).list({ app: "notes", collection: "notes", limit: 5 })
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

test("a new app is open to the person who asked for it alone, on every way to it, until they open it to others", async () => {
  notesApp();
  const deniz = await testPerson(store.db, "deniz", { on: [ada.id] });
  const ece = await testPerson(store.db, "ece", { on: [ada.id] });
  const boss = await testPerson(store.db, "boss", { owner: true });
  const key = frameKeyOf("a server secret");
  const as = (session: Session): Context => ({
    session,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    frameKey: key,
    hermes: async () => hub,
  });
  const code = (expected: string) => (error: unknown) =>
    error instanceof ORPCError && error.code === expected;
  const viaBot: Context = {
    ...as(deniz),
    session: null,
    bot: { profile: ada.id, person: deniz.user },
  };
  const { app } = await call(appRouter.apps.publish, { folder: "apps/notes" }, { context: viaBot });
  assert.equal(app.access.person?.id, "deniz");
  assert.equal(app.access.everyone, false);

  // Somebody else finds nothing: not in the list, by name, in its records or as a page's address.
  const other = as(ece);
  const place = { app: "notes", collection: "notes" };
  assert.deepEqual(await call(appRouter.apps.list, undefined, { context: other }), []);
  const { apps } = appRouter;
  for (const refused of [
    call(apps.get, { name: "notes" }, { context: other }),
    call(apps.history, { name: "notes" }, { context: other }),
    call(apps.problems, { name: "notes" }, { context: other }),
    call(apps.open, { name: "notes" }, { context: other }),
    call(apps.audience, { name: "notes" }, { context: other }),
    call(apps.remove, { name: "notes" }, { context: other }),
    call(apps.backend, { app: "notes" }, { context: other }),
    call(apps.records.list, place, { context: other }),
    call(apps.records.put, { ...place, data: { text: "x" } }, { context: other }),
  ])
    await assert.rejects(refused, code("NOT_FOUND"));
  await assert.rejects(
    call(apps.publish, { folder: "apps/notes" }, { context: other }),
    code("FORBIDDEN"),
  );
  // An owner knows of it and manages it, and reads nothing in it.
  const [managed] = await call(apps.list, undefined, { context: as(boss) });
  assert.deepEqual([managed?.access.opens, managed?.access.decides], [false, true]);
  await assert.rejects(
    call(apps.open, { name: "notes" }, { context: as(boss) }),
    code("FORBIDDEN"),
  );
  await assert.rejects(call(apps.records.list, place, { context: as(boss) }), code("FORBIDDEN"));

  const seen = { everyone: false, people: [] };
  const next = { everyone: false, people: ["ece"] };
  await assert.rejects(
    call(apps.setAudience, { name: "notes", seen, next }, { context: viaBot }),
    code("UNAUTHORIZED"),
    "a Bot never opens an app to others",
  );
  await call(apps.setAudience, { name: "notes", seen, next }, { context: as(deniz) });
  await assert.rejects(
    call(apps.setAudience, { name: "notes", seen, next }, { context: as(deniz) }),
    code("CONFLICT"),
  );

  // Ece's sign-in is a row here, so the frame's own address can be tried as well.
  await store.db.insert(session).values(ece.session);
  const opened = await call(apps.open, { name: "notes" }, { context: other });
  const deps = { db: store.db, key, bridge: "", ancestors: [] };
  const frame = () => serveAppFrame(new Request(`http://localhost${opened.url}`), deps);
  assert.equal((await frame()).status, 200);
  const put = { app: "notes", grant: opened.grant, action: "apps.records.list", input: place };
  await call(apps.call, put, { context: other });
  await assert.rejects(call(apps.remove, { name: "notes" }, { context: other }), code("FORBIDDEN"));

  // An owner's undo closes it again, and what Ece still has open stops at once.
  const [change] = (await listAudit(store.db, { limit: 5, subjects: ["appAudience"] })).entries;
  assert.ok(change?.subject === "appAudience");
  assert.deepEqual(change.people, ["deniz", "ece"]);
  await undoChange(store.db, { kind: "person", id: "boss" }, change.id);
  assert.equal((await frame()).status, 404);
  await assert.rejects(call(apps.call, put, { context: other }), code("FORBIDDEN"));

  // The name and its records stay Deniz's after the app is taken away.
  await call(apps.remove, { name: "notes" }, { context: as(deniz) });
  await assert.rejects(
    call(apps.publish, { folder: "apps/notes" }, { context: other }),
    code("FORBIDDEN"),
  );
});

test("one HTML file is an app: its name, its styles and what it cannot load come from the page", async () => {
  const deniz = await testPerson(store.db, "deniz", { on: [ada.id] });
  const context: Context = {
    session: null,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    hermes: async () => hub,
    bot: { profile: ada.id, person: deniz.user },
  };
  const publish = (page: string) => call(appRouter.apps.publish, { page }, { context });
  write("bots/ada/img/logo.svg", "<svg/>");
  write(
    "bots/ada/Aylık satış.html",
    `<title>Aylık satış</title><script src="https://cdn.example.com/a.js"></script>
     <main class="rounded-2xl p-5"><img src="img/logo.svg"><img src="img/gone.png"></main>`,
  );
  const { app } = await publish("bots/ada/Aylık satış.html");
  assert.deepEqual([app.name, app.title, app.files], ["aylik-satis", "Aylık satış", 3]);
  assert.equal(app.problems.length, 2);
  assert.match(app.problems[0]?.message ?? "", /https:\/\/cdn\.example\.com/);
  assert.match(app.problems[1]?.message ?? "", /img\/gone\.png/);

  const row = await appDesk(store.db).current("aylik-satis");
  assert.ok(row);
  await store.db.insert(session).values(deniz.session);
  const key = frameKeyOf("a server secret");
  const page = await serveAppFrame(
    new Request(`http://localhost${appFrameUrl(key, row.id, deniz.session.id)}`),
    { db: store.db, key, bridge: "", ancestors: [] },
  );
  const html = await page.text();
  assert.match(html, /^<!doctype html><html><head>/);
  assert.match(html, /href="novogent-page\.css"/);
  const styles = row.files["novogent-page.css"];
  assert.ok(styles);
  assert.match(String(await appDesk(store.db).file(styles.hash)), /\.rounded-2xl/);

  // Another page of the same file name is another app, until it says it is this one.
  write("reports/aylik-satis.html", "<title>Other</title>");
  await assert.rejects(publish("reports/aylik-satis.html"), /is taken by the app published from/);
  const block = (said: object) =>
    `<script type="application/json" id="novogent-app">${JSON.stringify(said)}</script><p>Hi</p>`;
  write("reports/aylik-satis.html", block({ name: "sales", title: "Sales" }));
  assert.equal((await publish("reports/aylik-satis.html")).app.title, "Sales");
  write("reports/aylik-satis.html", block({ name: "sales", backend: "server" }));
  await assert.rejects(publish("reports/aylik-satis.html"), /has no backend/);
});

test("an earlier version opens to look at, changes nothing, and goes back as the newest", async () => {
  const deniz = await testPerson(store.db, "deniz", { on: [ada.id] });
  const context: Context = {
    session: deniz,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    frameKey: frameKeyOf("a server secret"),
    hermes: async () => hub,
  };
  const { apps } = appRouter;
  notesApp();
  await call(apps.publish, { folder: "apps/notes" }, { context });
  notesApp({ title: "Notes, second" });
  await call(apps.publish, { folder: "apps/notes" }, { context });
  const [first, second] = await call(apps.history, { name: "notes" }, { context });
  assert.ok(first && second);
  const old = await call(apps.open, { name: "notes", version: first.id }, { context });
  assert.deepEqual([old.earlier, old.title], [true, "Notes"]);
  const at = { app: "notes", grant: old.grant, version: old.version };
  const list = { ...at, action: "apps.records.list", input: { collection: "notes" } };
  await call(apps.call, list, { context });
  const put = {
    ...at,
    action: "apps.records.put",
    input: { collection: "notes", data: { text: "x" } },
  };
  await assert.rejects(call(apps.call, put, { context }), /earlier version/);
  // Without the version it names, its grant is no key to the current one.
  await assert.rejects(
    call(apps.call, { ...list, version: undefined }, { context }),
    /Open the app/,
  );

  const { app, changed } = await call(
    apps.restore,
    { name: "notes", version: first.id },
    { context },
  );
  assert.deepEqual([app.title, changed], ["Notes", true]);
  assert.equal((await call(apps.history, { name: "notes" }, { context })).length, 3);
});

test("a record's write, removal and undo each name its collection to who follows the app", async () => {
  const deniz = await testPerson(store.db, "deniz", { on: [ada.id], owner: true });
  const mert = await testPerson(store.db, "mert", { on: [ada.id] });
  const context: Context = {
    session: deniz,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    frameKey: frameKeyOf("a server secret"),
    hermes: async () => hub,
  };
  const { apps } = appRouter;
  notesApp();
  await call(apps.publish, { folder: "apps/notes" }, { context });
  const desk = appDesk(store.db);
  const heard: string[] = [];
  const release = desk.followRecords(({ app, collection }) => heard.push(`${app}/${collection}`));
  const place = { app: "notes", collection: "notes" };
  const { id } = await call(apps.records.put, { ...place, data: { text: "x" } }, { context });
  await call(apps.records.remove, { ...place, id }, { context });
  const { entries } = await listAudit(store.db, { limit: 1 });
  await call(appRouter.company.undo, { id: entries[0]?.id ?? "" }, { context });
  release();
  assert.deepEqual(heard, ["notes/notes", "notes/notes", "notes/notes"]);
  const row = { ...place, access: "shared" as const, personId: "" };
  const asked = (userId: string) => hears(store.db, { userId, owner: false, shared: false }, row);
  assert.deepEqual([await asked(deniz.user.id), await asked(mert.user.id)], [true, false]);
});

test("a private collection is each person's own, a managed one its manager's too, and files follow the same rule", async () => {
  const deniz = await testPerson(store.db, "deniz", { on: [ada.id] });
  const ece = await testPerson(store.db, "ece", { on: [ada.id] });
  const mert = await testPerson(store.db, "mert", { on: [ada.id] });
  const boss = await testPerson(store.db, "boss", { owner: true });
  const as = (session: Session): Context => ({
    session,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    frameKey: frameKeyOf("a server secret"),
    hermes: async () => hub,
  });
  const code = (expected: string) => (error: unknown) =>
    error instanceof ORPCError && error.code === expected;
  const { apps, company } = appRouter;
  const collections = { diary: { access: "private" }, claims: { access: "managed" } };
  notesApp({ collections });
  await call(apps.publish, { folder: "apps/notes" }, { context: as(deniz) });
  await call(
    apps.setAudience,
    { name: "notes", seen: { everyone: false, people: [] }, next: { everyone: true, people: [] } },
    { context: as(deniz) },
  );
  const diary = { app: "notes", collection: "diary" };
  const claims = { app: "notes", collection: "claims" };
  const heard: string[] = [];
  const checks: Promise<unknown>[] = [];
  const release = appDesk(store.db).followRecords((row) => {
    for (const userId of ["deniz", "ece", "mert"])
      checks.push(
        hears(store.db, { userId, owner: false, shared: false }, row).then((heards) =>
          heards ? heard.push(`${row.collection}:${userId}`) : 0,
        ),
      );
  });

  // The same id is each person's own in a private collection, and the app's person reads no other's.
  await call(apps.records.put, { ...diary, id: "day", data: "ece" }, { context: as(ece) });
  await call(apps.records.put, { ...diary, id: "day", data: "deniz" }, { context: as(deniz) });
  const day = await call(apps.records.get, { ...diary, id: "day" }, { context: as(ece) });
  assert.deepEqual([day.data, day.person?.id], ["ece", "ece"]);
  const mine = await call(apps.records.list, diary, { context: as(deniz) });
  assert.deepEqual(
    mine.records.map((record) => record.data),
    ["deniz"],
  );
  await assert.rejects(
    call(apps.records.list, { ...diary, person: "ece" }, { context: as(boss) }),
    code("BAD_REQUEST"),
  );

  // A claim is Ece's and the managers', who change it as hers; Mert finds nothing.
  const claim = { ...claims, id: "c1" };
  await call(apps.records.put, { ...claim, data: { state: "open" } }, { context: as(ece) });
  const settled = await call(
    apps.records.put,
    { ...claim, data: { state: "paid" }, revision: 1 },
    { context: as(deniz) },
  );
  assert.deepEqual([settled.person?.id, settled.by.id, settled.revision], ["ece", "deniz", 2]);
  assert.equal((await call(apps.records.list, claims, { context: as(boss) })).records.length, 1);
  assert.deepEqual((await call(apps.records.list, claims, { context: as(mert) })).records, []);
  await assert.rejects(call(apps.records.get, claim, { context: as(mert) }), code("NOT_FOUND"));
  await assert.rejects(call(apps.records.remove, claim, { context: as(mert) }), code("NOT_FOUND"));
  await assert.rejects(
    call(apps.records.put, { ...claim, data: {} }, { context: as(mert) }),
    code("BAD_REQUEST"),
  );
  await Promise.all(checks);
  release();
  assert.deepEqual([...new Set(heard)].sort(), [
    "claims:deniz",
    "claims:ece",
    "diary:deniz",
    "diary:ece",
  ]);

  // The change log puts the claim back as Ece's.
  const latest = async (subject: "appRecord" | "appUpload") =>
    (await listAudit(store.db, { limit: 1, subjects: [subject] })).entries[0]?.id ?? "";
  await call(company.undo, { id: await latest("appRecord") }, { context: as(boss) });
  const back = await call(apps.records.get, claim, { context: as(ece) });
  assert.deepEqual([back.data, back.person?.id], [{ state: "open" }, "ece"]);

  // A file has its collection's readers, and comes back after its removal is undone.
  const opened = async (session: Session) => {
    const { grant } = await call(apps.open, { name: "notes" }, { context: as(session) });
    return { app: "notes", grant };
  };
  const file = new File(["receipt"], "../a/receipt.txt", { type: "text/plain" });
  const kept = await call(
    apps.files.put,
    { ...(await opened(ece)), collection: "claims", file },
    { context: as(ece) },
  );
  assert.deepEqual([kept.name, kept.size, kept.person?.id], ["a receipt.txt", 7, "ece"]);
  const read = async (session: Session) =>
    (
      await call(
        apps.files.open,
        { ...(await opened(session)), id: kept.id },
        { context: as(session) },
      )
    ).text();
  assert.equal(await read(deniz), "receipt");
  await assert.rejects(read(mert), code("NOT_FOUND"));
  const one = { app: "notes", id: kept.id };
  await assert.rejects(call(apps.files.remove, one, { context: as(mert) }), code("NOT_FOUND"));
  await assert.rejects(call(apps.files.copy, one, { context: as(mert) }), code("NOT_FOUND"));
  await call(apps.files.remove, one, { context: as(ece) });
  await assert.rejects(read(ece), code("NOT_FOUND"));
  await call(company.undo, { id: await latest("appUpload") }, { context: as(boss) });
  assert.equal(await read(ece), "receipt");

  // A later version that opens the diary to all shows nobody what was written in it before.
  notesApp({ collections: { ...collections, diary: {} } });
  const { app } = await call(apps.publish, { folder: "apps/notes" }, { context: as(deniz) });
  assert.match(app.problems.map(({ message }) => message).join(), /diary is shared now/);
  assert.deepEqual((await call(apps.records.list, diary, { context: as(deniz) })).records, []);
});
