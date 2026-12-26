import type { Page, Route, WebSocketRoute } from "@playwright/test";

import { expectWritten, settleChat } from "../../src/chat.ts";
import { signIn } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { fakeMicLaunch, fakeMicRecording, pageMicrophone, wav } from "../../src/fake-mic.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Voice with ada of the development Hermes. The voice sheet reads the development Hermes's real
// speech settings; transcription and the voice socket are answered in the page (a spoken turn
// would otherwise reach Microsoft's voice service), while each spoken turn goes to the Bot for
// real. The browser's microphone is Chromium's fake device playing a recording made here. ada's
// chat holds no scenario tags, so the fake model echoes the turn as Hermes hands it over,
// spoken-turn note first.
// voice-hermes.spec.ts covers the same paths through Hermes's own audio routes.

/** What the answered voice says: long enough to capture the call while it speaks. */
const SPOKEN = wav(25, () => 0);
/** A line that is over at once, for a call that has to be quiet again. */
const BRIEF = wav(0.3, () => 0);

test.use({ launchOptions: fakeMicLaunch(fakeMicRecording()) });
test.beforeEach(async ({ page }) => {
  await pageMicrophone(page);
});

// In an evidence run each capture takes twelve screenshots, and a call capture sends a spoken turn on each page.
test.describe.configure({ timeout: 900_000 });

const TRANSCRIBE = /\/rpc\/voice\/transcribe/;
const STATUS = /\/rpc\/voice\/status/;
const VOICE_SOCKET = /\/voice\//;

/** An oRPC answer as the RPC link reads it. */
const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });
/**
 * The Bot's voice socket, answered in the page: no turn is heard live, so each one goes as its
 * recording, and every sentence comes back whole as the answered voice.
 */
const speech = (socket: WebSocketRoute) => speaks(socket, SPOKEN);
const speaks = (socket: WebSocketRoute, clip: Buffer, said: string[] = []) =>
  socket.onMessage((message) => {
    if (typeof message !== "string") return;
    const frame = JSON.parse(message) as {
      type: string;
      turn?: number;
      id?: number;
      text?: string;
    };
    if (frame.type === "listen") socket.send(JSON.stringify({ type: "unheard", turn: frame.turn }));
    if (frame.type !== "say") return;
    said.push(frame.text ?? "");
    socket.send(JSON.stringify({ type: "clip", id: frame.id, mime: "audio/wav" }));
    socket.send(clip);
    socket.send(JSON.stringify({ type: "said", id: frame.id }));
  });
/** A Bot whose speech-to-text hears live: the words come in two parts, whole once the turn is done. */
const hearsLive = (parts: [string, string]) => (socket: WebSocketRoute) =>
  socket.onMessage((message) => {
    if (typeof message !== "string") return;
    const { type, turn } = JSON.parse(message) as { type: string; turn?: number };
    const say = (kind: string, text: string) =>
      socket.send(JSON.stringify({ type: kind, turn, text }));
    if (type === "listen") say("partial", parts[0]);
    if (type === "done") say("heard", parts.join(" "));
  });
/** An oRPC refusal with a code the procedure declares. */
const refuse = (code: string, status: number) => (route: Route) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ json: { defined: true, code, status, message: code } }),
  });
const READY = {
  inUse: "hermes",
  hears: true,
  speaks: true,
  hearing: "Local Whisper",
  speaking: "Microsoft Edge TTS",
  options: [
    { id: "hermes", ready: true, needs: null },
    { id: "openai", ready: false, needs: "key" },
    { id: "elevenlabs", ready: false, needs: "key" },
  ],
  settingUp: false,
};
/** A Hermes that can speak but has nothing to hear with yet. */
const DEAF = {
  ...READY,
  hears: false,
  hearing: null,
  options: [{ id: "hermes", ready: false, needs: "setup" }, ...READY.options.slice(1)],
};

const composer = (page: Page) => page.locator("#composer");
const callSurface = (page: Page) => page.locator("dialog[data-phase]");
const dictate = (page: Page) => page.locator('[data-voice="dictate"]');
const dictateDone = (page: Page) => page.locator('[data-voice="dictate-done"]');

async function openChat(page: Page, bot = fixtures.ada): Promise<void> {
  await page.goto(`/bots/${bot}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  // A reply still running from another spec would hold the next turn.
  const live = page.getByRole("log").locator('article[aria-busy="true"]');
  if ((await live.count()) > 0) {
    await page
      .locator("#chat-stop")
      .click()
      .catch(() => undefined);
    await expect(live).toHaveCount(0, { timeout: 30_000 });
  }
}

/** A call whose voice hears and speaks: transcription and speech are answered in the page. */
async function hearingCall(page: Page, words: string): Promise<void> {
  await page.route(STATUS, (route) => answer(route, READY));
  await page.route(TRANSCRIBE, (route) => answer(route, { text: words }));
  await page.routeWebSocket(VOICE_SOCKET, speech);
  await openChat(page);
  await page.locator("#chat-call").click();
  await expect(callSurface(page)).toHaveAttribute("data-phase", "speaking", { timeout: 90_000 });
}

test("Settings › Voice opens the voice sheet; a voice that needs a key asks for it in place", async ({
  page,
  capture,
}) => {
  await page.goto("/settings/models");
  const row = page.locator("#settings-voice");
  await expect(row).toBeVisible({ timeout: 60_000 });
  await expect(row, "the row names the voice in use").toContainText(/Hermes/, { timeout: 60_000 });
  await row.focus();
  await page.keyboard.press("Enter");
  const sheet = page.locator("dialog[open]");
  const openai = sheet.locator('[data-voice-option="openai"] > button');
  await expect(openai).toBeVisible({ timeout: 60_000 });
  await expect(sheet.locator('[data-voice-option="hermes"] > button')).toHaveAttribute(
    "aria-current",
    "true",
  );
  await openai.focus();
  await page.keyboard.press("Enter");
  await expect(openai).toHaveAttribute("aria-expanded", "true");
  const key = sheet.locator('input[type="password"]');
  await expect(key).toBeVisible();
  await expect(sheet.locator('button[type="submit"]'), "nothing to use yet").toBeDisabled();
  await capture("voice-sheet", async (each) => {
    await each.goto("/settings/models");
    await each.locator("#settings-voice").click({ timeout: 60_000 });
    const opened = each.locator("dialog[open]");
    await opened.locator('[data-voice-option="openai"] > button').click({ timeout: 60_000 });
    await expect(opened.locator('input[type="password"]')).toBeVisible();
  });
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await row.click();
  const scope = sheet.locator("#voice-every-bot");
  await expect(scope).toHaveAttribute("aria-checked", "false");
  await openai.click();
  await key.fill("not-a-credential");
  await scope.click();
  await expect(scope).toHaveAttribute("aria-checked", "true");
  await expect(key).toHaveCount(0);
  await openai.click();
  await expect(key).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await row.click();
  await expect(scope).toHaveAttribute("aria-checked", "false");
  await expect(key).toHaveCount(0);
  await page.keyboard.press("Escape");
  unreached(info(), "voice-key-rejected", "a key check needs a real key, which a spec never types");
  unreached(
    info(),
    "voice-setting-up",
    "setting up would install speech recognition on the server",
  );
});

test("signing out closes this session's voice socket and refuses both media routes", async ({
  browser,
  stack,
  owner,
}) => {
  const cookies = await signIn(stack, owner);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies, origins: [] },
  });
  try {
    const media = await context.newPage();
    await media.goto("/api/health");
    const voice = await media.evaluateHandle(async (bot) => {
      const socket = new WebSocket(`/voice/${bot}`);
      return new Promise<WebSocket>((resolve, reject) => {
        socket.onopen = () => resolve(socket);
        socket.onerror = () => reject(new Error("voice connection refused"));
      });
    }, fixtures.ada);
    const closed = voice.evaluate(
      (socket) =>
        new Promise<number>((resolve) => {
          socket.onclose = (event) => resolve(event.code);
        }),
    );
    const settings = await context.newPage();
    await settings.goto("/settings/profile");
    await settings.locator("#settings-sign-out").click();
    await expect(settings).toHaveURL(/\/login/, { timeout: 30_000 });
    expect(await closed).toBe(4401);
    const refused = await media.evaluate(async (bot) => {
      const probe = (url: string) =>
        new Promise<boolean>((resolve) => {
          const socket = new WebSocket(url);
          socket.onopen = () => {
            resolve(false);
            socket.close();
          };
          socket.onerror = () => resolve(true);
        });
      return Promise.all([
        probe(`/voice/${bot}`),
        probe(`/screen/${bot}?viewer=${crypto.randomUUID()}`),
      ]);
    }, fixtures.ada);
    expect(refused).toEqual([true, true]);
  } finally {
    await context.close();
  }
});

test("the composer's microphone turns speech into text to read over, and says when it cannot", async ({
  page,
  capture,
}) => {
  await page.route(TRANSCRIBE, (route) => answer(route, { text: "Book the train for Friday" }));
  await capture("dictation", async (each) => {
    await each.route(TRANSCRIBE, (route) => answer(route, { text: "Book the train for Friday" }));
    await openChat(each);
    await dictate(each).click();
    await expect(dictateDone(each)).toBeEnabled({ timeout: 30_000 });
  });
  // On a phone, words written meanwhile on another device arrive under the recording.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await openChat(page);
  await dictate(page).click();
  await expect(dictateDone(page)).toBeEnabled({ timeout: 30_000 });
  await expect(dictateDone(page), "Done takes focus while it records").toBeFocused();
  // The account answers the same until the words land: a draft gone from it was sent elsewhere.
  const kept = /\/rpc\/drafts\/get/;
  const draft = { text: "Please", quotes: [], version: Date.now() };
  await page.route(kept, (route) => answer(route, draft));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expectWritten(composer(page), "Please", { timeout: 30_000 });
  await expect(dictateDone(page), "the recording goes on").toBeEnabled();
  if (wide) await page.setViewportSize(wide);
  await expect(dictateDone(page), "the recording goes on").toBeEnabled();
  await dictateDone(page).click();
  await expectWritten(composer(page), "Please Book the train for Friday", {
    message: "the words land in the box; nothing is sent",
    timeout: 30_000,
  });
  await page.unroute(kept);

  await dictate(page).click();
  await expect(dictateDone(page)).toBeEnabled({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(dictateDone(page), "Esc cancels the recording").toHaveCount(0);
  await expectWritten(composer(page), "Please Book the train for Friday");

  // Hermes without speech-to-text refuses the recording, and the composer says so.
  await page.unroute(TRANSCRIBE);
  await page.route(TRANSCRIBE, refuse("VOICE_NOT_SET_UP", 409));
  await dictate(page).click();
  await expect(dictateDone(page)).toBeEnabled({ timeout: 30_000 });
  // A tap at once records nothing; a moment of speech is a recording.
  await page.waitForTimeout(1500);
  await dictateDone(page).click();
  await expect(page.locator("[data-sonner-toast]").first()).toContainText(
    /Voice typing isn’t set up|Sesle yazma henüz kurulmadı/,
    { timeout: 60_000 },
  );
  await composer(page).fill("");
  unreached(info(), "microphone-refused", "the browser's fake device always lends the microphone");
  unreached(info(), "insecure-page", "the stack is served from this computer, a secure context");
});

test("the person teaches a name that is misheard, and the account keeps it", async ({ page }) => {
  await page.goto("/settings/profile");
  const row = page.locator("#speech-words");
  await row.click();
  const words = page.locator("[data-speech-word]");
  await words.first().getByRole("textbox").first().fill("Novogent");
  await words.first().getByRole("textbox").last().fill("nova gent");
  await page.locator('[data-action="add-speech-word"]').click();
  await expect(words.nth(1).getByRole("textbox").first()).toBeFocused();
  await page.locator('[data-action="save-speech-words"]').click();
  await expect(row).toContainText("1");
  await page.reload();
  await row.click();
  await expect(words, "the row left empty is not kept").toHaveCount(1);
  await expect(words.first().getByRole("textbox").last()).toHaveValue("nova gent");
  await words.first().getByRole("button").click();
  await page.locator('[data-action="save-speech-words"]').click();
  await expect(words).toHaveCount(0);
});

test("while the browser asks for the microphone, a call and dictation say so, and hanging up returns the focus", async ({
  page,
}) => {
  // The browser's own question stands open: nobody answered it yet.
  await page.addInitScript(() => {
    navigator.permissions.query = () =>
      Promise.resolve(Object.assign(new EventTarget(), { state: "prompt" }) as PermissionStatus);
    navigator.mediaDevices.getUserMedia = () => new Promise<MediaStream>(() => undefined);
  });
  await page.route(STATUS, (route) => answer(route, READY));
  await page.routeWebSocket(VOICE_SOCKET, speech);
  await openChat(page);
  const asks = /Allow the microphone|mikrofona izin ver/;
  await page.locator("#chat-call").click();
  await expect(callSurface(page)).toContainText(asks, { timeout: 30_000 });
  await callSurface(page).locator('[data-call-control="end"]').click();
  await expect(page.locator("#chat-call")).toBeFocused();
  await dictate(page).click();
  await expect(page.getByRole("status").filter({ hasText: asks })).toBeVisible();
});

test("dictation shows the words while they are said and needs no second transcription", async ({
  page,
}) => {
  let transcribed = 0;
  await page.route(TRANSCRIBE, (route) => {
    transcribed += 1;
    return answer(route, { text: "the recording" });
  });
  await page.routeWebSocket(VOICE_SOCKET, hearsLive(["Book the train", "for Friday"]));
  await openChat(page);
  await composer(page).fill("");
  await dictate(page).click();
  await expect(page.locator('[data-voice="heard"]')).toHaveText("Book the train", {
    timeout: 30_000,
  });
  await expectWritten(composer(page), "", { message: "nothing lands before Done" });
  await dictateDone(page).click();
  await expectWritten(composer(page), "Book the train for Friday", { timeout: 30_000 });
  expect(transcribed).toBe(0);
  await composer(page).fill("");
});

/** A call on a Hermes that cannot hear yet: what it hears stays unsent. */
async function deafCall(page: Page): Promise<void> {
  await page.route(STATUS, (route) => answer(route, DEAF));
  await page.route(TRANSCRIBE, refuse("VOICE_NOT_SET_UP", 409));
  await page.routeWebSocket(VOICE_SOCKET, speech);
  await openChat(page);
}

test("a call opens full screen, says when the voice is not set up, folds into the chat and ends", async ({
  page,
  capture,
}) => {
  await deafCall(page);
  await page.locator("#chat-call").click();
  const surface = callSurface(page);
  await expect(surface).toBeVisible();
  await expect(surface.getByRole("alert"), "the development Hermes cannot hear").toBeVisible({
    timeout: 60_000,
  });
  await capture("call-not-set-up", async (each) => {
    await deafCall(each);
    await each.locator("#chat-call").click();
    await expect(callSurface(each).getByRole("alert")).toBeVisible({ timeout: 60_000 });
  });
  const mute = surface.locator("button[aria-pressed]");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.press("Escape");
  const pill = page.locator('[data-call="live"]');
  await expect(pill, "Esc folds the call into a live pill").toBeVisible();
  await expect(surface).not.toBeVisible();
  await pill.click();
  await expect(surface).toBeVisible();

  await surface.locator('[data-call-control="end"]').click();
  await expect(surface).toHaveCount(0);
  await expect(pill).toHaveCount(0);
  await expect(page.locator("#chat-call")).toBeEnabled();
});

test("on a call the person's words go to the Bot as a spoken turn, its answer is said, and both land in the chat", async ({
  page,
  capture,
}) => {
  const words = `What is on today ${Math.random().toString(36).slice(2, 7)}`;
  await hearingCall(page, words);
  const surface = callSurface(page);
  await expect(surface, "the person's words show near the bottom").toContainText(words);
  await surface.locator('[data-call-control="end"]').click();
  await expect(surface).toHaveCount(0);
  await capture("call-speaking", async (each) => {
    await hearingCall(each, `What is on today ${Math.random().toString(36).slice(2, 7)}`);
  });

  const log = page.getByRole("log");
  const mine = log.locator('[data-role="user"]').filter({ hasText: words }).last();
  await expect(mine).toBeVisible({ timeout: 60_000 });
  await expect(mine.locator("svg.lucide-audio-lines"), "a spoken message is marked").toHaveCount(1);
  // Hermes answered it as a spoken turn: its note for voice reached the model the fake echoes.
  const reply = log.locator("article").filter({ hasText: "live spoken conversation" }).last();
  await expect(reply).toBeVisible({ timeout: 60_000 });

  const read = reply.locator('[data-voice="read-aloud"]');
  const readLabel = await read.getAttribute("aria-label");
  await read.click();
  await expect(read, "Read aloud turns into Stop").not.toHaveAttribute(
    "aria-label",
    readLabel ?? "",
  );
  await read.click();
  await expect(read).toHaveAttribute("aria-label", readLabel ?? "");

  unreached(info(), "call-bot-hangs-up", "the fake model never ends a reply with the hang-up mark");
  unreached(info(), "call-barge-in", "the fake microphone cannot talk over the Bot on cue");
});

test("long requests of a call go on as jobs: each shows by its name, can be stopped, and the result is said", async ({
  page,
}) => {
  const said: string[] = [];
  const ask = (scenario: string) =>
    page.route(TRANSCRIBE, (route) =>
      answer(route, { text: `Find dinner ideas [[scenario: ${scenario}]]` }),
    );
  await settleChat(page, fixtures.bora);
  await page.route(STATUS, (route) => answer(route, READY));
  await page.routeWebSocket(VOICE_SOCKET, (socket) => speaks(socket, BRIEF, said));
  await openChat(page, fixtures.bora);
  const surface = callSurface(page);
  const hangUp = async () => {
    await surface.locator('[data-call-control="end"]').click();
    await expect(surface).toHaveCount(0);
  };
  await ask("helpers");
  await page.locator("#chat-call").click();
  await expect
    .poll(() => said.join(" "), { timeout: 120_000, message: "the result comes back by voice" })
    .toContain("Both helpers are back");
  expect(said.join(" "), "the reply that sent them off was said too").toContain("two helpers off");
  await hangUp();

  await ask("helpers hold");
  await page.locator("#chat-call").click();
  const jobs = surface.locator("[data-call-job]");
  await expect(jobs).toHaveCount(2, { timeout: 90_000 });
  await expect(jobs.filter({ hasText: "Find three recipe ideas" })).toBeVisible();
  await jobs.first().getByRole("button").click();
  await expect(jobs, "the other one goes on").toHaveCount(1, { timeout: 30_000 });
  await hangUp();
  // Hanging up stops nothing: the job still runs in the chat, where it is stopped now.
  const running = page.locator('[data-helper][data-status="running"]');
  await expect(running).toHaveCount(1);
  await running.locator("button:not([aria-expanded])").click();
  await expect(running).toHaveCount(0, { timeout: 30_000 });
  unreached(info(), "call-job-by-voice", "the fake model cannot tell which job words name");
});

test("a call nobody talks on asks once, stays for an answer, and else ends and says so in the chat", async ({
  page,
}) => {
  await page.clock.install();
  await page.route(STATUS, (route) => answer(route, READY));
  // The microphone's one sound holds no words, so it does not count as somebody speaking.
  await page.route(TRANSCRIBE, (route) => answer(route, { text: "" }));
  await page.routeWebSocket(VOICE_SOCKET, (socket) => speaks(socket, BRIEF));
  await openChat(page);
  const noise = page.waitForResponse(TRANSCRIBE, { timeout: 60_000 });
  await page.locator("#chat-call").click();
  await noise;
  const surface = callSurface(page);
  const listens = page.locator('dialog[data-phase="listening"]');
  await expect(listens).toBeVisible({ timeout: 30_000 });
  const here = surface.getByRole("button", { name: /I’m still here|Buradayım/ });
  await page.clock.fastForward(121_000);
  await expect(here).toBeVisible();
  await expect(listens, "the question is said").toBeVisible({ timeout: 30_000 });
  await here.click();
  await expect(here).toHaveCount(0);
  await page.clock.fastForward(60_000);
  await expect(here, "the clock began again").toHaveCount(0);
  // A sound still being heard adds up to a minute, so the time passes in steps until it asks.
  await expect(async () => {
    await page.clock.fastForward(10_000);
    await expect(here).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await page.clock.fastForward(31_000);
  await expect(surface).toHaveCount(0, { timeout: 30_000 });
  await expect(
    page.getByText(/Call ended, nobody spoke|Arama bitti, kimse konuşmadı/),
  ).toBeVisible();
});

function info() {
  return test.info();
}
