import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expectWritten } from "../../src/chat.ts";
import { pageMicrophone, receivedVoiceBytes } from "../../src/fake-mic.ts";
import { giveFakeVoice } from "../../src/fake-voice.ts";
import { sha256Of, uploadThroughDrops, workingFolder, writeRandomFile } from "../../src/files.ts";
import {
  NOTES_CONNECTION,
  NOTES_KEY,
  newNotesKey,
  notesConnectionSeen,
  sha256Text,
  storedNotesKeyHash,
} from "../../src/notes-connection.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, useDevelopmentBots } from "../../src/test.ts";
import { ONE_PIXEL_PNG, hideCompany, resize, scratch, shoot, test } from "./window.ts";

const fixtures = useDevelopmentBots();

// Conversations in the desktop window: groups, routines, calls, a running reply, files, cards.

let shell: ElectronApplication | null = null;

test("a group chat in the window: naming nobody asks both Bots, each answering from its own memory", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  const cookies = (await owner.session()).cookies;
  // One memory entry each, written before the group's first turn (Hermes reads memory as a member's
  // session starts) and taken away after.
  const tag = Date.now().toString(36);
  const facts = { ada: `Codeword: amber-${tag}`, bora: `Codeword: cobalt-${tag}` };
  const written: string[] = [];
  for (const [bot, fact] of Object.entries(facts)) {
    const memories = join(devHermesHome, "profiles", bot, "memories");
    // Hermes keeps a `.lock` beside a memory file once it has locked it; the lock holds no memory.
    const files = existsSync(memories)
      ? readdirSync(memories).filter((name) => !name.endsWith(".lock"))
      : [];
    if (files.length > 0)
      throw new Error(`${bot} already remembers something: ${files.join(", ")}`);
    mkdirSync(memories, { recursive: true });
    writeFileSync(join(memories, "MEMORY.md"), fact);
    written.push(memories);
  }
  let groupId = "";
  try {
    const made: unknown = await rpc(
      stack,
      "groups/create",
      { name: `Desktop group ${tag}`, botIds: [fixtures.ada, fixtures.bora] },
      cookies,
      120_000,
    );
    groupId = typeof made === "object" && made !== null && "id" in made ? String(made.id) : "";
    expect(groupId).toMatch(/^g-/);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    const row = page.locator(`a[href="/groups/${groupId}"]`).first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.click();
    const composer = page.locator("#group-composer");
    await expect(composer).toBeVisible({ timeout: 60_000 });
    await composer.fill("What is your codeword? [[scenario: recall codeword]]");
    await composer.press("Enter");
    const said = (bot: string, text: string) =>
      page.getByRole("log").locator(`section[data-speaker="${bot}"]`).filter({ hasText: text });
    await expect(said(fixtures.ada, facts.ada)).toHaveCount(1, { timeout: 120_000 });
    await expect(said(fixtures.bora, facts.bora)).toHaveCount(1, { timeout: 120_000 });
    await expect(page.locator("#group-send")).toBeVisible({ timeout: 120_000 });
    await expect(said(fixtures.ada, facts.bora)).toHaveCount(0);
    await expect(said(fixtures.bora, facts.ada)).toHaveCount(0);
  } finally {
    if (groupId) await rpc(stack, "groups/remove", { groupId }, cookies).catch(() => undefined);
    for (const memories of written)
      for (const name of readdirSync(memories)) rmSync(join(memories, name), { force: true });
  }
});

test("a routine set up in the window's chat runs on time, and its result arrives in that chat", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  test.setTimeout(360_000);
  const cookies = (await owner.session()).cookies;
  const name = `Desktop routine ${Date.now().toString(36)}`;
  const mineOf = async () => {
    const list = (await rpc(stack, "routines/all", undefined, cookies, 60_000)) as {
      routines: { id: string; name: string; botId: string }[];
    };
    return list.routines.filter((each) => each.name === name);
  };
  const removeMine = async () => {
    for (const { botId, id } of await mineOf())
      await rpc(stack, "routines/remove", { botId, routineId: id }, cookies);
  };
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    const row = page.locator(`a[href="/bots/${fixtures.bora}"]`).first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.click();
    // The chat open before it has the same composer for a moment after the address changed, and
    // would set the routine up on its own Bot.
    await expect(page).toHaveURL(`${stack.web}/bots/${fixtures.bora}`);
    const composer = page.locator("#composer");
    await expect(composer).toHaveAccessibleName(/bora/i, { timeout: 60_000 });
    await composer.fill(`Every quarter of an hour, please [[scenario: routine-soon ${name}]]`);
    await composer.press("Enter");
    const log = page.getByRole("log");
    await expect(
      log.locator("article").filter({ hasText: `I set up the routine ${name}` }),
    ).toBeVisible({ timeout: 90_000 });
    // A Bot sets no more than four runs an hour; the person may choose every minute.
    const mine = (await mineOf()).at(0);
    if (!mine) throw new Error("The Bot set no routine up");
    const often = { kind: "every", minutes: 1 };
    await rpc(
      stack,
      "routines/update",
      { botId: mine.botId, routineId: mine.id, when: often },
      cookies,
      60_000,
    );
    // Hermes's scheduler checks every minute; the result is written into the chat with no turn.
    await expect(
      log
        .locator(`article[data-routine-result="${name}"] [data-result-peek]`)
        .filter({ hasText: "Fake reply" }),
      "the routine's result arrives in the open chat",
    ).toBeVisible({ timeout: 200_000 });
  } finally {
    // Left behind, it would run every minute in the development Hermes.
    await removeMine();
  }
});

test("a call in the window goes on while the window is hidden, and voice notes go both ways there", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  test.setTimeout(480_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `desk-voice-${tag}`;
  const id = await createBot(
    stack,
    { profileName, name: `Desk voice ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
  // Hermes's own audio routes with the stand-in engine, as in voice-hermes.spec.ts.
  const voice = giveFakeVoice(profileName);
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await pageMicrophone(page);
    await expect(
      page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first(),
    ).toBeVisible({ timeout: 60_000 });
    await page.goto(new URL(`/bots/${id}`, stack.web).href);
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    const log = page.getByRole("log");
    const words = `Desk call ${tag}`;
    voice.hear(words);
    const received = receivedVoiceBytes(page, id);
    await page.locator("#chat-call").click();
    const surface = page.locator("dialog[data-phase]");
    // Hide mid-sentence so the microphone must keep collecting samples in the background.
    await expect(surface).toHaveAttribute("data-phase", "hearing", {
      timeout: 30000,
    });
    const reopen = await hideCompany(shell, page);
    await expect
      .poll(received, {
        message: "Hermes heard the turn and the answer is said while the window is hidden",
        timeout: 120_000,
      })
      .toBeGreaterThan(0);
    await page.waitForTimeout(16_000);
    await reopen();
    await expect(surface, "the call is still on when the window is back").toBeVisible();
    await surface.locator('[data-call-control="end"]').click();
    await expect(surface).toHaveCount(0, { timeout: 30_000 });
    await expect(log.locator('[data-role="user"]').filter({ hasText: words })).toHaveCount(1, {
      timeout: 60_000,
    });
    await expect(
      log.locator("article").filter({ hasText: "live spoken conversation" }),
    ).toHaveCount(1);

    await expect(log.locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });
    voice.hear(`Send me a voice note [[scenario: voice-note Desk morning ${tag}]]`);
    await page.locator('[data-voice="dictate"]').click();
    const panel = page.locator('[role="group"]:has([data-voice="dictate-done"])');
    await expect(panel.locator(".tabular-nums")).toHaveText("0:01", { timeout: 30_000 });
    await panel.locator('[data-voice="send-note"]').click();
    await expect(
      log
        .locator('[data-role="user"]')
        .filter({ hasText: "Send me a voice note" })
        .locator("[data-voice-note]"),
      "the person's voice note",
    ).toBeVisible({ timeout: 60_000 });
    const theirs = log
      .locator("article")
      .filter({ hasText: "Here is a voice note." })
      .locator("[data-voice-note]");
    await expect(theirs, "the Bot's recording").toBeVisible({ timeout: 120_000 });
    await theirs.locator("button").click();
    await expect(theirs).toHaveAttribute("data-voice-note", "playing", { timeout: 30_000 });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("a running reply takes a change of course, a message at its next step, a queued one and Stop; a reply's files show", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  const cookies = (await owner.session()).cookies;
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(new URL(`/bots/${fixtures.ada}`, page.url()).href);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const log = page.getByRole("log");
  const live = log.locator('article[aria-busy="true"]');
  const bubble = (text: string) => log.locator('[data-role="user"]').filter({ hasText: text });
  const tag = () => Math.random().toString(36).slice(2, 8);
  const longTurn = async () => {
    await composer.fill(`Desktop flow ${tag()} [[scenario: long]]`);
    await composer.press("Enter");
    await expect(live).toContainText("A long reply", { timeout: 60_000 });
  };

  // Enter changes course by default (ada leaves Hermes's busy-input setting at its default).
  await longTurn();
  const correction = `Make it short ${tag()}`;
  await composer.fill(correction);
  await composer.press("Enter");
  await expect(bubble(correction)).toHaveAttribute("data-pending", "redirected", {
    timeout: 30_000,
  });
  await expect(log.locator("article").filter({ hasText: `Fake reply: ${correction}` })).toBeVisible(
    { timeout: 60_000 },
  );
  await expect(live).toHaveCount(0, { timeout: 60_000 });

  // The send menu adds a message at the next step; Alt+Enter queues one, which can be taken back.
  await longTurn();
  const steer = `Add a summary ${tag()}`;
  await composer.fill(steer);
  await page.locator("#chat-send-menu").click();
  await page.locator('[data-how="steer"]').click();
  await expect(bubble(steer)).toHaveAttribute("data-pending", "steered", { timeout: 30_000 });
  const queued = `Never mind ${tag()}`;
  await composer.fill(queued);
  await composer.press("Alt+Enter");
  const takeBack = bubble(queued).locator('button[name="take-back"]');
  await expect(takeBack).toBeVisible({ timeout: 30_000 });
  await takeBack.click();
  await expect(bubble(queued)).toHaveCount(0, { timeout: 30_000 });
  await expectWritten(composer, queued);

  // Stop needs an empty field.
  await composer.fill("");
  await page.locator("#chat-stop").click();
  await expect(live).toHaveCount(0, { timeout: 30_000 });

  // A reply's files: the picture shows in place and the sheet is a card, as in the browser.
  const folder = join(workingFolder(), "novogent-scratch");
  mkdirSync(folder, { recursive: true });
  const picture = join(folder, "desktop-picture.png");
  const sheet = join(folder, `desktop-sheet-${tag()}.csv`);
  writeFileSync(picture, Buffer.from(ONE_PIXEL_PNG, "base64"));
  writeFileSync(sheet, "a,b\n1,2\n");
  await composer.fill(`Send it [[scenario: deliver ${picture} ${sheet}]]`);
  await composer.press("Enter");
  const card = log.locator(`[data-file="${basename(sheet)}"]`);
  await expect(card).toBeVisible({ timeout: 60_000 });
  const reply = log
    .locator("article")
    .filter({ has: page.locator(`[data-file="${basename(sheet)}"]`) });
  await expect(reply.locator("img")).toBeVisible({
    timeout: 30_000,
  });
  rmSync(sheet);
});

test("a 300 MB file uploads in the window through dropped connections and shows in its folder", async ({
  stack,
  launch,
  shellData,
}, info) => {
  const folder = `desktop-files-${Date.now().toString(36)}`;
  const here = join(workingFolder(), folder);
  const files = mkdtempSync(join(tmpdir(), "novogent-desktop-files-"));
  scratch.push(files);
  mkdirSync(here);
  try {
    const name = `big-${folder}.bin`;
    const source = join(files, name);
    const hash = writeRandomFile(source, 300 * 1024 * 1024);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await page.locator('[data-rail] a[href="/files"]').click();
    await page.locator(`[data-entry="${folder}"] a`).click();
    await expect(page.locator("#files-empty")).toBeVisible({ timeout: 60_000 });
    await uploadThroughDrops(page, source, name);
    await expect(page.locator(`[data-entry="${folder}/${name}"]`)).toBeVisible({ timeout: 30_000 });
    expect(await sha256Of(join(here, name)), "the uploaded file holds the same bytes").toBe(hash);
    await shoot(shell, page, info, "files-uploaded", "en", { widths: [1280] });
  } finally {
    rmSync(here, { recursive: true, force: true });
  }
});

test("a connection a Bot adds in the window's chat takes the key typed into its card, and the Passwords page shows the key without it", async ({
  stack,
  owner,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const clean = async () => {
    await rpc(
      stack,
      "connections/remove",
      { botId: fixtures.bora, connection: NOTES_CONNECTION },
      cookies,
    ).catch(() => undefined);
    await rpc(
      stack,
      "passwords/removeKey",
      { botId: fixtures.bora, name: NOTES_KEY },
      cookies,
    ).catch(() => undefined);
  };
  await clean();
  try {
    const key = newNotesKey();
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.bora}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await page.locator(`a[href="/bots/${fixtures.bora}"]`).first().click();
    await expect(page).toHaveURL(`${stack.web}/bots/${fixtures.bora}`);
    const log = page.getByRole("log");
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    await page
      .locator("#composer")
      .fill(`Connect my notes [[scenario: connect ${NOTES_CONNECTION}]]`);
    await page.locator("#composer").press("Enter");
    const field = log.locator(`#connect-${NOTES_CONNECTION}-${NOTES_KEY}`);
    await expect(field).toBeVisible({ timeout: 90_000 });
    await shoot(shell, page, info, "chat-connect-card", "en", { widths: [1280] });
    await field.fill(key);
    // Enter answers the connection's row; Hermes connects it and closes the card on its own.
    await field.press("Enter");
    await expect(
      log.locator("p[role='status']").filter({ hasText: "1 of 1 connected" }).last(),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      log.locator("article").filter({ hasText: "The connection says:" }).last(),
    ).toBeVisible({ timeout: 90_000 });
    await expect
      .poll(notesConnectionSeen, {
        message: "the connection was called with the key typed",
        timeout: 60_000,
      })
      .toContain(sha256Text(key));
    expect(storedNotesKeyHash("bora"), "bora's credential store holds the key").toBe(
      sha256Text(key),
    );
    const history = JSON.stringify(
      await rpc(stack, "bots/history", { botId: fixtures.bora }, cookies),
    );
    expect(history.includes(key), "the chat history holds the key").toBe(false);

    await page.goto(`${stack.web}/bots/${fixtures.bora}/connections`);
    await expect(
      page.locator(`main a[href$="connection=${NOTES_CONNECTION}"]`).first(),
    ).toBeVisible({
      timeout: 60_000,
    });
    await page.goto(`${stack.web}/bots/${fixtures.bora}/passwords`);
    const row = page.locator(`#bot-keys-list li[data-key="${NOTES_KEY}"]`);
    await expect(row).toContainText(NOTES_CONNECTION, { timeout: 60_000 });
    expect((await page.content()).includes(key), "the Passwords page shows the key").toBe(false);
    await shoot(shell, page, info, "passwords-keys", "en", { widths: [1280] });
  } finally {
    await clean();
  }
});

test("an entry corrected on the window's memory page is what the Bot answers with on its next turn", async ({
  stack,
  owner,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `quill-${tag}`;
  // A word no other line of the Bot's instructions holds, so the fake model quotes only the entry.
  const project = `heron${tag}`;
  const before = `The supplier call for ${project} is on Mondays.`;
  const after = `The supplier call for ${project} moved to Wednesdays at 11:00.`;
  const bot = await createBot(
    stack,
    { profileName, name: `Quill ${tag}`, hue: 260, role: "", soul: "" },
    cookies,
  );
  try {
    const memories = join(devHermesHome, "profiles", profileName, "memories");
    mkdirSync(memories, { recursive: true });
    writeFileSync(join(memories, "MEMORY.md"), before);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.bora}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    const log = page.getByRole("log");
    const ask = async () => {
      await page.goto(`${stack.web}/bots/${bot}`);
      await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
      await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
      await expect(log.locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
      await page.locator("#composer").fill(`When is the call? [[scenario: recall ${project}]]`);
      await page.locator("#composer").press("Enter");
    };
    await ask();
    await expect(log.locator("article").filter({ hasText: `I remember: ${before}` })).toBeVisible({
      timeout: 120_000,
    });

    await page.goto(`${stack.web}/bots/${bot}/memory`);
    const entry = page.locator("[data-memory-entry]").filter({ hasText: project });
    await expect(entry).toBeVisible({ timeout: 60_000 });
    await entry.click();
    const editor = page.locator('textarea[id^="memory-"]');
    await expect(editor).toBeFocused();
    await editor.fill(after);
    // Under the test display the window reports no fine pointer, so Enter starts a new line; Save saves.
    await page.locator("li form button[type='submit']").click();
    await expect(editor).toHaveCount(0);
    await expect(
      page.locator("[data-memory-entry]").filter({ hasText: "Wednesdays" }),
    ).toBeVisible();

    await ask();
    await expect(log.locator("article").filter({ hasText: `I remember: ${after}` })).toBeVisible({
      timeout: 120_000,
    });
    await shoot(shell, page, info, "memory-corrected-answer", "en", { widths: [1280] });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});

test("in the window: a link brings text to a chat, a message is pinned, two chats sit side by side, a reply draws maths, a diagram and a live page, and the routine calendar shows", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  test.setTimeout(300_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const bot = fixtures.bora;
  const routine = `Smoke calendar ${tag}`;
  const folder = join(workingFolder(), "novogent-scratch");
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, `desktop-card-${tag}.html`),
    `<!doctype html><html><head><title>Card</title></head><body>
<button data-hermes-send="card ping ${tag}">Ping</button></body></html>`,
  );
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: bot,
      name: routine,
      when: { kind: "time", hour: 3, minute: 15, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: `${routine}: say hello in one line.` },
    },
    cookies,
    60_000,
  )) as { id: string };
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    const composer = page.locator("#composer");
    const log = page.getByRole("log");

    // A link the system hands to the running app.
    const brought = `From a link ${tag}`;
    await shell.evaluate(
      ({ app }, link) => app.emit("second-instance", {}, ["novogent", link], "/"),
      `novogent://bots/${bot}?text=${encodeURIComponent(brought)}`,
    );
    await page.waitForURL(`${stack.web}/bots/${bot}**`, { timeout: 30_000 });
    await expectWritten(composer, brought, { timeout: 60_000 });
    await expect(page).not.toHaveURL(/[?&]text=/);
    await composer.fill("");

    // A pinned message shows in the pins panel.
    await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    const asked = `pin ${tag}`;
    await composer.fill(asked);
    await composer.press("Enter");
    const reply = log.locator("article", { hasText: `Fake reply: ${asked}` });
    await expect(reply).toBeVisible({ timeout: 60_000 });
    await reply.getByRole("button", { name: /^Pin$/ }).click({ timeout: 60_000 });
    await expect(reply.getByRole("button", { name: /^Unpin$/ })).toBeVisible({ timeout: 30_000 });
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="pins"]').click();
    const panel = page.locator('aside[data-chat-panel="pins"]');
    await expect(panel.locator("[data-pin]", { hasText: `Fake reply: ${asked}` })).toBeVisible();
    await panel.locator("[data-close-panel]").click();
    await reply.getByRole("button", { name: /^Unpin$/ }).click();

    // Maths, a diagram and a live page whose button sends a turn.
    const rich = `rich ${tag}`;
    await composer.fill(
      `${rich} $E=mc^2$\n\n\`\`\`mermaid\ngraph TD; A-->B\n\`\`\`\n\n::preview{file="novogent-scratch/desktop-card-${tag}.html"}`,
    );
    await composer.press("Enter");
    const richReply = log.locator("article", { hasText: `Fake reply: ${rich}` });
    await expect(richReply).toBeVisible({ timeout: 60_000 });
    await expect(richReply.locator("[data-math] math")).toBeVisible({ timeout: 30_000 });
    await expect(richReply.locator('[data-diagram="drawn"] img')).toBeVisible({ timeout: 30_000 });
    const card = richReply.locator(`[data-preview="desktop-card-${tag}.html"] iframe`);
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.contentFrame().getByRole("button", { name: "Ping" }).click();
    await expect(log).toContainText(`Fake reply: card ping ${tag}`, { timeout: 60_000 });
    await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });

    // Two chats side by side.
    await resize(shell, page, 1440);
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="beside"]').click();
    await page.locator(`[data-beside="${fixtures.ada}"]`).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("with") === fixtures.ada);
    await expect(page.locator("#composer-beside")).toBeVisible({ timeout: 60_000 });
    await page.locator("[data-close-beside]").click();
    await expect(page.locator("#composer-beside")).toHaveCount(0);
    await resize(shell, page, 1280);

    // The routine calendar, day, week and month.
    await page.goto(new URL("/routines", stack.web).href);
    const pick = (value: string) =>
      page.locator(`main label:has(> input[type="radio"][value="${value}"])`).click();
    await pick("calendar");
    await expect(page).toHaveURL(/view=calendar/);
    await page.getByRole("button", { name: /^Next week$/ }).click();
    await expect(
      page.locator(`main [data-calendar-day] a[href="/bots/${bot}/routines/${made.id}"]`).first(),
    ).toBeVisible({ timeout: 60_000 });
    await pick("month");
    await expect(page).toHaveURL(/span=month/);
    await expect(page.locator("main button[data-day]").nth(27)).toBeVisible();
    await pick("day");
    await expect(page).toHaveURL(/span=day/);
  } finally {
    await rpc(stack, "routines/remove", { botId: bot, routineId: made.id }, cookies).catch(
      () => undefined,
    );
    rmSync(join(folder, `desktop-card-${tag}.html`), { force: true });
  }
});
