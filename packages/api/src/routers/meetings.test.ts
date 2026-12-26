import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

import { appAskUsage } from "@novogent/db/schema/apps";
import { meetingWords } from "@novogent/db/schema/meetings";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { endCallOf } from "../company/meetings";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { MEETING_WORDS_DAYS, meetLink } from "../schemas/meetings";
import { appRouter } from "./index";

const LINK = "https://meet.google.com/abc-defg-hij";
const DAY_MS = 86_400_000;

/** A company whose Bot can take notes; its `hermes` command keeps what a call was started with. */
async function company(t: TestContext) {
  const folder = await mkdtemp(join(tmpdir(), "novogent-meetings-"));
  const bin = join(folder, "hermes");
  const wish = join(folder, "wish.json");
  await writeFile(
    bin,
    `#!/bin/sh\nif [ "$4" = check ]; then echo '{"ready": "ready"}'; else cat > '${wish}'; fi\n`,
    { mode: 0o755 },
  );
  const store = createTestDatabase();
  const hub = new HermesHub({ install: { home: folder, bin, agentDir: folder } });
  t.after(async () => {
    await hub.close();
    store.close();
    await rm(folder, { recursive: true, force: true });
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const deniz = await testPerson(store.db, "deniz", { on: [ada] });
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  let state: object = { state: "waiting", noticeAt: null, captions: null };
  const cards: { title: string; body: string; assignee?: string | null }[] = [];
  const asked: string[] = [];
  const notes = {
    title: "Launch",
    summary: "The launch moves to Monday.",
    decisions: ["Launch on Monday"],
    tasks: [
      { text: "Send the price list", who: "Mert", when: "tomorrow" },
      { text: "Book the room", who: "Olga", when: "" },
    ],
  };
  const usage = {
    input_tokens: 100,
    output_tokens: 10,
    cache_read_tokens: 0,
    reasoning_tokens: 0,
    cost_usd: 0.02,
  };
  hub.api.request = async (_method, path, input) => {
    if (path === "/api/profiles")
      return input.schema.parse({
        profiles: [{ name: "default", is_default: true, path: folder }],
      });
    const name = path.split("/").at(-1) ?? "";
    asked.push(name);
    if (path.endsWith("/kanban/tasks")) {
      const card = input.body as (typeof cards)[number];
      cards.push(card);
      return input.schema.parse({
        task: {
          ...card,
          assignee: null,
          priority: 0,
          id: `t-${cards.length}`,
          status: "todo",
          created_at: 1_800_000_000,
        },
      });
    }
    const card = cards[Number(/\/tasks\/t-(\d+)$/.exec(path)?.[1]) - 1];
    if (card)
      return input.schema.parse({
        task: { ...card, assignee: null, id: name, status: "todo", created_at: 1_800_000_000 },
        events: [],
        comments: [],
        links: { parents: [], children: [] },
        link_tasks: [],
        runs: [],
      });
    if (name === "leave") state = { ...state, state: "ended", reason: "left" };
    const answers: Record<string, unknown> = {
      state,
      leave: state,
      words: { words: [{ who: "Mert", said: "I send the price list.", at: 12 }], next: null },
      forget: { forgotten: true },
      write: { started: true },
      written: { state: "done", notes, used: [{ service: "openrouter", model: "m", usage }] },
      drop: { dropped: true },
      dispatch: { spawned: 0 },
    };
    return input.schema.parse(answers[name] ?? {});
  };
  const shared = { db: store.db, trustedOrigins: [], hermes: async () => hub };
  return {
    db: store.db,
    ada,
    deniz,
    mert,
    cards,
    asked,
    now: (next: object) => (state = next),
    wished: async () => {
      for (let tries = 0; tries < 100; tries += 1) {
        const text = await readFile(wish, "utf8").catch(() => "");
        if (text) return JSON.parse(text) as { link: string; notice: string; language: string };
        await pause(20);
      }
      return assert.fail("nobody was sent to the call");
    },
    as: (session: typeof deniz) => ({ context: { session, ...shared } }),
    bot: { context: { session: null, bot: { profile: ada, person: deniz.user }, ...shared } },
  };
}

test("a call ends in notes, words for thirty days and cards the person chose", async (t) => {
  const { db, ada, as, deniz, mert, cards, now, wished } = await company(t);
  const { meetings } = appRouter;
  const wish = { botId: ada, link: `${LINK}?authuser=0`, language: "tr" as const };
  const { id, refused } = await call(meetings.start, wish, as(deniz));
  assert.equal(refused, null);
  assert.ok(id);
  const sent = await wished();
  assert.equal(sent.link, LINK);
  assert.equal(sent.language, "Turkish");
  assert.match(sent.notice, /not alıyorum/);
  // One call at a time in the whole company, whoever asks.
  assert.equal((await call(meetings.start, wish, as(mert))).refused, "busy");

  now({ state: "ended", reason: "over", noticeAt: Date.now() / 1000, captions: null });
  const read = () => call(meetings.get, { id }, as(deniz));
  for (let tries = 0; tries < 200 && (await read()).notes !== "done"; tries += 1) await pause(100);
  const notes = await read();
  assert.deepEqual([notes.state, notes.reason, notes.title], ["ended", "over", "Launch"]);
  assert.deepEqual(notes.decisions, ["Launch on Monday"]);
  assert.deepEqual(
    notes.tasks.map(({ here }) => here),
    [true, false],
  );
  assert.equal(notes.words?.lines[0]?.at, 12_000);
  const left = (notes.words?.forgetAt ?? 0) - Date.now();
  assert.ok(left > (MEETING_WORDS_DAYS - 1) * DAY_MS && left <= MEETING_WORDS_DAYS * DAY_MS);
  assert.equal((await db.select().from(appAskUsage))[0]?.cost, 0.02);

  await call(meetings.addTasks, { id, tasks: [0] }, as(deniz));
  await call(meetings.addTasks, { id, tasks: [0] }, as(deniz));
  assert.deepEqual(
    cards.map(({ title }) => title),
    ["Send the price list"],
  );
  assert.match(cards[0]?.body ?? "", /Mert/);
  assert.ok((await read()).tasks[0]?.cardId);

  await call(meetings.forgetWords, { id }, as(deniz));
  assert.deepEqual(await db.select().from(meetingWords), []);
  assert.equal((await read()).summary, "The launch moves to Monday.");
});

test("a call is its person's alone, and no Bot starts one", async (t) => {
  const { ada, as, bot, deniz, mert, asked } = await company(t);
  const { meetings } = appRouter;
  const wish = { botId: ada, link: LINK, language: "en" as const };
  await assert.rejects(call(meetings.start, wish, bot));
  assert.equal(
    (await call(meetings.start, { ...wish, link: "https://example.test/abc" }, as(deniz))).refused,
    "link",
  );
  const { id } = await call(meetings.start, wish, as(deniz));
  assert.ok(id);
  await assert.rejects(call(meetings.get, { id }, as(mert)), { code: "NOT_FOUND" });
  await assert.rejects(call(meetings.leave, { id }, as(mert)), { code: "NOT_FOUND" });
  assert.deepEqual((await call(meetings.page, { botId: ada }, as(mert))).meetings, []);
  assert.equal(asked.includes("leave"), false);

  await call(meetings.leave, { id }, as(deniz));
  assert.equal(asked.includes("leave"), true);
  await call(meetings.delete, { id }, as(deniz));
  assert.equal(await call(meetings.card, { botId: ada }, as(deniz)), null);
});

test("a Bot that is deleted leaves its call, and its person keeps the words", async (t) => {
  const { db, ada, as, asked, deniz } = await company(t);
  const { meetings } = appRouter;
  const { id } = await call(
    meetings.start,
    { botId: ada, link: LINK, language: "en" as const },
    as(deniz),
  );
  assert.ok(id);
  await endCallOf(as(deniz).context, ada);
  assert.equal(asked.includes("leave"), true);
  assert.equal((await call(meetings.get, { id }, as(deniz))).state, "ended");
  assert.equal((await db.select().from(meetingWords)).length, 1);
});

test("only the address of one Google Meet call is taken", () => {
  assert.equal(meetLink(" meet.google.com/ABC-defg-hij?pli=1 "), LINK);
  assert.equal(meetLink("https://meet.google.com.example.test/abc-defg-hij"), null);
  assert.equal(meetLink("https://meet.google.com/new"), null);
});
