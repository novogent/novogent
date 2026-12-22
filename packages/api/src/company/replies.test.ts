import { user } from "@novogent/db/schema/auth";
import { botIdOf } from "./identity";
import { createTestDatabase } from "@novogent/db/testing";
import { bindTestProfiles } from "./identity.fixtures";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { handlePluginCall, type ToolChannel } from "./channel";
import { pageChecks } from "./page-checks";
import { PageProofs, pageProofs } from "./page-proofs";
import type { ReplyMarkdown } from "./replies";

// What a Bot hears about a reply through the channel route, after it was sent and before: the files
// the server would not serve, what the chat's Markdown (core's parser, stood in for here) shows only
// as text, and what an open app measured of its pages.

const store = createTestDatabase();
let ada: string;
let open: HermesHub;
let active: string | null = null;
let base = "";
let workspace = "";
before(async () => {
  base = await mkdtemp(join(tmpdir(), "novogent-replies-"));
  workspace = join(base, "workspace");
  await mkdir(join(base, "hermes"), { recursive: true });
  await mkdir(workspace, { recursive: true });
  open = hub();
  await bindTestProfiles(store.db, open, ["default", "ada"]);
  await store.db.insert(user).values({ id: "u1", name: "Owner", email: "owner@example.test" });
  ada = botIdOf(open, "ada");
  await writeFile(join(workspace, "board.html"), "<p>Board</p>");
});
after(() => store.close());
after(() => rm(base, { recursive: true, force: true }));

const channel: ToolChannel = {
  token: "the-token",
  holding: () => true,
  identify: async (name) => botIdOf(open, name),
  check: async () => {},
  close: async () => {},
};
/** The Hermes the check reads served folders from, and the turn that runs in the session `s1`. */
const hub = () =>
  ({
    install: { bin: "hermes", agentDir: "/opt/hermes", home: join(base, "hermes") },
    bot: (profile: string) => ({
      profile,
      workspace,
      runningSubmission: async (session: string) => (session === "s1" ? active : null),
      transcript: async () => ({
        rows: [{ role: "user", display_metadata: { submission_id: "person:u1/a" } }],
        nextCursor: null,
      }),
    }),
  }) as unknown as HermesHub;

/** The one registered view the checks know: `ad-results`, whose data holds a number of clicks. */
const viewNamed = async (name: string) =>
  name === "ad-results"
    ? {
        id: "view-1",
        schema: {
          type: "object",
          properties: { clicks: { type: "number" } },
          required: ["clicks"],
        },
        template: `<main class="p-4"></main>`,
        sample: { clicks: 1 },
      }
    : null;

function check(
  text: string,
  markdown: ReplyMarkdown,
  {
    token = channel.token,
    draw = false,
    running = null,
  }: { token?: string; draw?: boolean; running?: string | null } = {},
) {
  active = running;
  return handlePluginCall(
    new Request("http://127.0.0.1:5731/plugin/replies/check", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        profile: "ada",
        session: "s1",
        args: draw ? { text, draw } : { text },
      }),
    }),
    { kind: "reply" },
    {
      remote: "127.0.0.1",
      channel,
      services: {
        server: { db: store.db, hermes: () => Promise.resolve(open), trustedOrigins: [] },
        markdown: () => markdown,
        viewNamed,
      },
    },
  );
}

const notes = async (response: Response) =>
  z.object({ ok: z.literal(true), notes: z.array(z.string()) }).parse(await response.json()).notes;

test("a reply's missing widget, unserved file, HTML and web picture each come back as a note", async () => {
  const missing = join(workspace, "missing.pdf");
  const response = await check(`MEDIA:${missing}\n\n::preview{file="gone.html"}`, {
    previews: ["board.html", "gone.html"],
    html: ["<div>"],
    pictures: ["https://example.com/a.png"],
    widgets: ['::metric needs value="…", a number such as 21430 or 32K'],
    views: [],
  });
  assert.equal(response.status, 200);
  const found = await notes(response);
  assert.equal(found.length, 5);
  assert.match(found[0] ?? "", /^::preview\{file="gone\.html"\} shows nothing/);
  assert.ok(found[1]?.startsWith(`MEDIA:${missing} hands nothing over`));
  assert.match(found[2] ?? "", /^<div> shows as plain text/);
  assert.match(
    found[3] ?? "",
    /^::metric needs value=.*, so the person sees an empty card in its place\.$/,
  );
  assert.match(found[4] ?? "", /https:\/\/example\.com\/a\.png shows only as a link/);
});

test("a view that names no registered view, or whose data misses its schema, comes back as a note", async () => {
  const found = await notes(
    await check("```view ad-results\n{}\n```", {
      previews: [],
      html: [],
      pictures: [],
      widgets: [],
      views: [
        { name: "ad-results", data: { clicks: 12 }, problem: null },
        { name: "ad-results", data: { clicks: "many" }, problem: null },
        { name: "funnel", data: {}, problem: null },
      ],
    }),
  );
  assert.equal(found.length, 2);
  assert.match(found[0] ?? "", /^```view ad-results data does not meet its schema: clicks: /);
  assert.match(found[1] ?? "", /^```view funnel names no registered view .*empty card/);
});

test("a page that showed with a fault comes back once, and again only when its file changed", async () => {
  const reply: ReplyMarkdown = {
    previews: ["board.html"],
    html: [],
    pictures: [],
    widgets: [],
    views: [{ name: "ad-results", data: { clicks: 12 }, problem: null }],
  };
  const drawn = (version: string) =>
    pageChecks(store.db).note(
      ada,
      { kind: "file", path: "board.html", version },
      { width: 343, scheme: "dark", problems: [{ kind: "edge", gap: 0, count: 4 }] },
    );
  drawn("one");
  pageChecks(store.db).note(
    ada,
    { kind: "view", version: "view-1" },
    { width: 343, scheme: "light", problems: [{ kind: "overflow", by: 80 }] },
  );
  const found = await notes(await check("…", reply));
  assert.equal(found.length, 2);
  assert.match(
    found[0] ?? "",
    /^::preview\{file="board\.html"\} shows, but at 343 px wide in the dark theme 4 pieces of text are only 0 px from the card's edge/,
  );
  assert.match(found[1] ?? "", /^```view ad-results shows, but .* 80 px wider .*views\.save/);
  drawn("one");
  assert.deepEqual(await notes(await check("…", reply)), []);
  drawn("two");
  assert.equal((await notes(await check("…", reply))).length, 1);
});

test("a reply's pages are drawn by its person's open app before it is sent, and told only once", async (t) => {
  const reply: ReplyMarkdown = {
    previews: ["board.html"],
    html: [],
    pictures: [],
    widgets: [],
    views: [{ name: "ad-results", data: { clicks: 12 }, problem: null }],
  };
  const answered = async (running: string | null = "person:u1/a") =>
    z
      .object({ notes: z.array(z.string()), pages: z.string() })
      .parse(await (await check("…", reply, { draw: true, running })).json());

  const proofs = pageProofs(store.db);
  t.after(proofs.subscribe("u2", () => assert.fail("Only the sender's app can draw the page.")));
  const nobody = await answered();
  assert.deepEqual(nobody.notes, []);
  assert.match(nobody.pages, /^Not drawn: only an open Novogent app of .*: board\.html, view ad-/);

  const stop = proofs.subscribe("u1", (id) => {
    assert.equal(proofs.take("u2", id), null, "another person's app is not handed the page");
    const proof = proofs.take("u1", id);
    assert.equal(proofs.take("u1", id), null, "another app draws nothing");
    const wide = proof?.page === "<p>Board</p>";
    assert.equal(proof?.offline, !wide, "a view is drawn without network, the Bot's own page with");
    proofs.drawn("u2", id, []);
    proofs.drawn("u1", id, [
      { width: 343, scheme: "light", problems: [] },
      { width: 343, scheme: "dark", problems: wide ? [{ kind: "overflow", by: 80 }] : [] },
    ]);
  });
  t.after(stop);
  const routine = await answered("7d71f61b-544a-48ad-8b98-27cb33a6dcf6");
  assert.match(routine.pages, /^Not drawn: /, "a turn no person started has no app to draw it");
  const found = await answered();
  assert.equal(found.notes.length, 1);
  assert.match(found.notes[0] ?? "", /^::preview\{file="board\.html"\} shows, but .*dark.* 80 px/);
  assert.match(found.pages, /^Drawn at a phone's width .*: board\.html, view ad-results\.$/);
  assert.deepEqual(await notes(await check("…", reply)), [], "the next turn does not repeat it");
});

test("a page no app takes, or one that never comes to rest, leaves the check without a drawing", async () => {
  const proof = { page: "<p>Hi</p>", css: "", data: null, offline: false };
  const proofs = new PageProofs(10, 10);
  proofs.subscribe("u1", () => {});
  assert.equal(await proofs.draw("u1", proof), null);
  proofs.subscribe("u1", (id) => proofs.take("u1", id));
  assert.equal(await proofs.draw("u1", proof), null);
});

test("a reply that showed in full has no note, and a call without the token is refused", async () => {
  const shown = { previews: ["board.html"], html: [], pictures: [], widgets: [], views: [] };
  assert.deepEqual(await notes(await check('::preview{file="board.html"}', shown)), []);
  assert.equal((await check("All done.", shown, { token: "another-token" })).status, 401);
});
