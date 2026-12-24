import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { expectWritten } from "../../src/chat.ts";
import { createBot, rpc } from "../../src/account.ts";
import {
  fakeMicLaunch,
  fakeMicRecording,
  pageMicrophone,
  receivedVoiceBytes,
} from "../../src/fake-mic.ts";
import { giveFakeVoice } from "../../src/fake-voice.ts";
import { expect, test } from "../../src/test.ts";

// Voice through Hermes's own audio routes. A Bot this spec makes hears and speaks with the stand-in
// engine of scripts/dev/fake-voice.mjs, plugged in as Hermes's command providers, so transcription,
// speech and the Bot's text_to_speech tool run inside Hermes as they would with a real voice. The
// browser's microphone is Chromium's fake device playing a sentence-like sound. Headless Chromium
// never reports a page as hidden, so the background test sets the page's visibility itself; the
// desktop spec hides a real window.

// The recording loops, so it outlasts a slow call: said again, the sentence is a second turn.
test.use({ launchOptions: fakeMicLaunch(fakeMicRecording(300)) });
test.beforeEach(async ({ page }) => {
  await pageMicrophone(page);
});
test.describe.configure({ mode: "serial", timeout: 600_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `echo-${tag}`;
let testBotId: string;
let voice: { hear: (words: string) => void } | null = null;

test.beforeAll(async ({ stack, owner }) => {
  const cookies = (await owner.session()).cookies;
  testBotId = await createBot(
    stack,
    { profileName, name: `Echo ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  voice = giveFakeVoice(profileName);
});

test.afterAll(async ({ stack, owner }) => {
  const cookies = (await owner.session()).cookies;
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
});

const hear = (words: string) => {
  if (!voice) throw new Error("The Bot has no voice");
  voice.hear(words);
};
const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
/** A message sent while a reply still streams joins that turn; each step waits for the last. */
const settled = (page: Page) =>
  expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

/** Records from the composer's microphone for about a second, then ends it with `finish`. */
async function record(page: Page, finish: "dictate-done" | "send-note"): Promise<void> {
  await page.locator('[data-voice="dictate"]').click();
  const panel = page.locator('[role="group"]:has([data-voice="dictate-done"])');
  await expect(panel.locator(".tabular-nums")).toHaveText("0:01", { timeout: 30_000 });
  await panel.locator(`[data-voice="${finish}"]`).click();
  await expect(panel).toHaveCount(0, { timeout: 120_000 });
}

/** What a hidden page reports, and the event the app listens for. */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((next) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (next ? "hidden" : "visible"),
    });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => next });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("dictation hears through the Bot's own Hermes speech-to-text and fills the text box", async ({
  page,
}) => {
  const words = `Book a table for two ${tag}`;
  hear(words);
  await openChat(page);
  await record(page, "dictate-done");
  await expectWritten(composer(page), words, { message: "the words are in the box to read over" });
});

test("a recording that did not get through is kept, so Try again writes its words", async ({
  page,
}) => {
  const words = `Say this only once ${tag}`;
  hear(words);
  await openChat(page);
  await page.route(/\/rpc\/voice\/transcribe/, (route) => route.abort(), { times: 1 });
  await record(page, "dictate-done");
  await page.locator("[data-sonner-toast] [data-action]").click();
  // The box may still hold what the last test dictated, as its draft.
  await expectWritten(composer(page), new RegExp(`${words}$`), { message: "the kept words" });
  expect((await composer(page).innerText()).split(words), "written once").toHaveLength(2);
});

test("a call started from the chat's header goes on while the page is hidden, and its turn lands once", async ({
  page,
}) => {
  const words = `What is the plan for today ${tag}`;
  hear(words);
  await openChat(page);
  const received = receivedVoiceBytes(page, testBotId);
  await page.locator("#chat-call").click();
  const surface = page.locator("dialog[data-phase]");
  await expect(surface).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title ?? null), {
      message: "the system's media controls name the call",
    })
    .toBe(`Call with Echo ${tag}`);
  // Out of sight before the person's first turn ends, and long enough that the page's live streams
  // start over when it is back (15 s).
  await setHidden(page, true);
  await expect
    .poll(received, {
      message: "Hermes heard the turn and the answer is said while the page is hidden",
      timeout: 120_000,
    })
    .toBeGreaterThan(0);
  await page.waitForTimeout(16_000);
  expect(await page.evaluate(() => document.visibilityState)).toBe("hidden");
  await setHidden(page, false);
  await expect(surface, "the call is still on when the page is back").toBeVisible();
  await surface.locator('[data-call-control="end"]').click();
  await expect(surface).toHaveCount(0, { timeout: 30_000 });

  const mine = log(page).locator('[data-role="user"]').filter({ hasText: words });
  await expect(mine, "the person's turn shows once").toHaveCount(1, { timeout: 60_000 });
  const reply = log(page).locator("article").filter({ hasText: "live spoken conversation" });
  await expect(reply, "and the Bot's answer once").toHaveCount(1, { timeout: 60_000 });
});

test("a voice note goes to the Bot with its words, and a voice note the Bot records plays in the chat", async ({
  page,
  capture,
}) => {
  const words = `Pick up the parcel ${tag}`;
  hear(words);
  await openChat(page);
  await settled(page);
  await record(page, "send-note");
  const mine = log(page).locator('[data-role="user"]').filter({ hasText: words });
  await expect(mine.locator("[data-voice-note]"), "the person's voice note").toBeVisible({
    timeout: 60_000,
  });
  await expect(
    log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: "${words}"` }),
    "the Bot read the words Hermes heard",
  ).toBeVisible({ timeout: 120_000 });
  const playMine = mine.locator("[data-voice-note] button");
  await playMine.click();
  await expect(mine.locator("[data-voice-note]"), "the recording plays back").toHaveAttribute(
    "data-voice-note",
    /playing|paused/,
    { timeout: 30_000 },
  );

  await settled(page);
  hear(`Send me a voice note [[scenario: voice-note Good morning ${tag}]]`);
  await record(page, "send-note");
  const theirs = log(page)
    .locator("article")
    .filter({ hasText: "Here is a voice note." })
    .locator("[data-voice-note]");
  await expect(theirs, "the Bot's text_to_speech recording is a voice note").toBeVisible({
    timeout: 120_000,
  });
  await theirs.locator("button").click();
  await expect(theirs).toHaveAttribute("data-voice-note", "playing", { timeout: 30_000 });
  await capture("voice-notes", async (each) => {
    await openChat(each);
    await expect(each.locator("[data-voice-note]").last()).toBeVisible({ timeout: 60_000 });
  });
});
