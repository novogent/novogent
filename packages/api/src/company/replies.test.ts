import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { handleReplyCheck, type ToolChannel } from "./channel";
import { pageChecks } from "./page-checks";
import type { ReplyMarkdown } from "./replies";

// What the plugin's hook hears about a Bot's last reply, through the channel route: the files the
// server would not serve, and what the chat's Markdown (core's parser, stood in for here) showed
// only as text.

let base = "";
let workspace = "";
before(async () => {
  base = await mkdtemp(join(tmpdir(), "novogent-replies-"));
  workspace = join(base, "workspace");
  await mkdir(join(base, "hermes"), { recursive: true });
  await mkdir(workspace, { recursive: true });
  await writeFile(join(workspace, "board.html"), "<p>Board</p>");
});
after(() => rm(base, { recursive: true, force: true }));

const channel: ToolChannel = {
  token: "the-token",
  holding: () => true,
  check: async () => {},
  close: async () => {},
};
/** The Hermes the check reads served folders from; the working folder is the Bot's. */
const hub = () =>
  ({
    install: { bin: "hermes", agentDir: "/opt/hermes", home: join(base, "hermes") },
    bot: () => ({ workspace }),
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
      }
    : null;

function check(text: string, markdown: ReplyMarkdown, token = channel.token) {
  return handleReplyCheck(
    new Request("http://127.0.0.1:5731/plugin/replies/check", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ profile: "ada", args: { text } }),
    }),
    {
      remote: "127.0.0.1",
      channel,
      hermes: () => Promise.resolve(hub()),
      markdown: () => markdown,
      viewNamed,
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
  assert.match(found[0] ?? "", /^::preview\{file="gone\.html"\} showed nothing/);
  assert.ok(found[1]?.startsWith(`MEDIA:${missing} handed nothing over`));
  assert.match(found[2] ?? "", /^<div> showed as plain text/);
  assert.match(
    found[3] ?? "",
    /^::metric needs value=.*, so the person saw an empty card in its place\.$/,
  );
  assert.match(found[4] ?? "", /https:\/\/example\.com\/a\.png showed only as a link/);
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
    pageChecks.note(
      "ada",
      { kind: "file", path: "board.html", version },
      { width: 343, scheme: "dark", problems: [{ kind: "edge", gap: 0, count: 4 }] },
    );
  drawn("one");
  pageChecks.note(
    "ada",
    { kind: "view", version: "view-1" },
    { width: 343, scheme: "light", problems: [{ kind: "overflow", by: 80 }] },
  );
  const found = await notes(await check("…", reply));
  assert.equal(found.length, 2);
  assert.match(
    found[0] ?? "",
    /^::preview\{file="board\.html"\} showed, but at 343 px wide in the dark theme 4 pieces of text are only 0 px from the card's edge/,
  );
  assert.match(found[1] ?? "", /^```view ad-results showed, but .* 80 px wider .*views\.save/);
  drawn("one");
  assert.deepEqual(await notes(await check("…", reply)), []);
  drawn("two");
  assert.equal((await notes(await check("…", reply))).length, 1);
});

test("a reply that showed in full has no note, and a call without the token is refused", async () => {
  const shown = { previews: ["board.html"], html: [], pictures: [], widgets: [], views: [] };
  assert.deepEqual(await notes(await check('::preview{file="board.html"}', shown)), []);
  assert.equal((await check("All done.", shown, "another-token")).status, 401);
});
