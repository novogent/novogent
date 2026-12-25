import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { expectWritten, settleChat } from "../../src/chat.ts";
import { workingFolder } from "../../src/files.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The composer and the actions around messages, with bora of the development Hermes: slash
// commands, a goal, a side question, stop, the three ways a message goes while a reply is written
// (change course, join at the next step, wait), a queued message edited or sent now, a request
// done in the background, and the Bot setting that picks Enter's, files,
// drafts, editing a sent message, reactions, pins, maths, diagrams and live previews, find in
// chat, the chat's export and its info.

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.bora}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

/** The export sheet, told apart from the other dialogs a chat page may show by its button. */
const exportSheet = (page: Page) =>
  page.getByRole("dialog").filter({ has: page.locator('[data-export="save"]') });

async function say(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

/** Sends the field's text one of the ways the menu beside the send button offers. */
async function sendBy(page: Page, how: "redirect" | "steer" | "queue"): Promise<void> {
  await page.locator("#chat-send-menu").click();
  await page.locator(`[data-how="${how}"]`).click();
}

const tag = () => Math.random().toString(36).slice(2, 8);

test("typing / opens the command palette, which the keyboard walks and completes", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await composer(page).fill("/");
  const palette = page.getByRole("listbox");
  await expect(palette).toBeVisible();
  await expect(palette.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  // The list scrolls along with the choice, down to its last command and back.
  const last = (await palette.getByRole("option").count()) - 1;
  for (let step = 0; step < last; step += 1) await composer(page).press("ArrowDown");
  await expect(palette.getByRole("option").nth(last)).toHaveAttribute("aria-selected", "true");
  await expect(palette.getByRole("option").nth(last)).toBeInViewport({ ratio: 0.9 });
  for (let step = last; step > 1; step -= 1) await composer(page).press("ArrowUp");
  await expect(palette.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
  await composer(page).press("Tab");
  await expectWritten(composer(page), "/btw ");
  await capture("chat-commands", async (each) => {
    await openChat(each);
    await composer(each).fill("/");
    await expect(each.getByRole("listbox")).toBeVisible();
  });
  await composer(page).fill("");
});

test("/goal sets a goal the chip shows; it pauses, keeps going and clears", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "/goal Write the weekly report");
  const chip = page.locator('[data-chip="goal"]');
  await expect(chip).toBeVisible({ timeout: 60_000 });
  await expect(chip).toContainText("Write the weekly report");
  await capture("chat-goal", async (each) => {
    await openChat(each);
    await expect(each.locator('[data-chip="goal"]')).toBeVisible({ timeout: 60_000 });
  });
  await settleChat(page, fixtures.bora);
  await chip.click();
  await page.locator('[data-item="goal-terms"]').click();
  await page.locator('[name="goal-done"]').fill("The report names every open order");
  await page.locator('[data-action="goal-save"]').click();
  await expect(page.locator('[name="goal-done"]')).toHaveCount(0, { timeout: 60_000 });
  await chip.click();
  await expect(page.locator('[data-goal-term="done"]').last()).toContainText("every open order");
  await page.keyboard.press("Escape");
  await settleChat(page, fixtures.bora);
  // Stopping the goal's turn may pause the goal itself; the first item switches whichever it is.
  await expect(chip).toBeVisible({ timeout: 60_000 });
  const paused = (await chip.locator("svg.lucide-pause").count()) > 0;
  await chip.click();
  await page.getByRole("menuitem").first().click();
  await expect(chip.locator(paused ? "svg.lucide-target" : "svg.lucide-pause")).toBeVisible({
    timeout: 30_000,
  });
  await chip.click();
  await page.getByRole("menuitem").last().click();
  await expect(chip).toHaveCount(0, { timeout: 30_000 });
});

test("/loop sets a repeat the chip shows with its cadence; it pauses, resumes and stops", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  // `--later` holds the first run an hour, so no turn starts while the chip is worked.
  await say(page, "/loop 1h --later --times 3 Check the build");
  const chip = page.locator('[data-chip="loop"]');
  await expect(chip).toHaveAttribute("data-status", "active", { timeout: 60_000 });
  await capture("chat-loop", async (each) => {
    await openChat(each);
    await expect(each.locator('[data-chip="loop"]')).toBeVisible({ timeout: 60_000 });
  });
  await chip.click();
  await expect(page.getByRole("menu")).toContainText("Check the build");
  await page.getByRole("menuitem").first().click();
  await expect(chip).toHaveAttribute("data-status", "paused", { timeout: 30_000 });
  await chip.click();
  await page.getByRole("menuitem").first().click();
  await expect(chip).toHaveAttribute("data-status", "active", { timeout: 30_000 });
  await chip.click();
  await page.getByRole("menuitem").last().click();
  await expect(chip).toHaveCount(0, { timeout: 30_000 });
});

test("/model opens the Bot's model sheet, and a command that would leave the Bot Chat is refused", async ({
  page,
  stack,
  owner,
}) => {
  await settleChat(page, fixtures.bora);
  // The offer to turn notifications on is a dialog of its own and can appear beside the sheet.
  const sheet = page.locator("dialog[open]");
  await say(page, "/model");
  await expect(sheet).toBeVisible();
  await expectWritten(composer(page), "", { message: "the command is not sent" });
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // Typed with a word, the sheet opens searching for it, with a field to change the search.
  await say(page, "/model fake");
  await expect(sheet.locator('input[type="search"]')).toHaveValue("fake");
  await page.keyboard.press("Escape");

  // Hermes runs a command it receives as a message; /new would put a new session in its place.
  const before = await log(page).locator("article").count();
  await say(page, "/new");
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "/new" })).toBeVisible();
  await expectWritten(composer(page), "/new", { message: "the draft stays" });
  expect(await log(page).locator("article").count(), "nothing is sent").toBe(before);
  await composer(page).fill("");

  // The server refuses it too, for any client.
  const { cookies } = await owner.session();
  await expect(
    rpc(stack, "bots/send", { botId: fixtures.bora, text: "/model sonnet" }, cookies),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    rpc(stack, "bots/send", { botId: fixtures.bora, text: "/reset now" }, cookies),
  ).rejects.toMatchObject({ status: 400 });
});

test("/btw asks on the side; the answer shows in its own card", async ({ page }) => {
  await settleChat(page, fixtures.bora);
  await say(page, "/btw What day is it?");
  const aside = log(page).locator("section").filter({ hasText: "What day is it?" });
  await expect(aside).toBeVisible({ timeout: 60_000 });
  await expect(aside.locator("p.text-shimmer")).toHaveCount(0, { timeout: 60_000 });
  await aside.locator("button").click();
  await expect(aside).toHaveCount(0);
});

test("a long reply takes a message at its next step from the send menu, and the stop button stops it", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Write it all down [[scenario: long]]");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });
  await capture("chat-streaming", async (each) => {
    await openChat(each);
    await expect(log(each).locator('article[aria-busy="true"]')).toContainText("long reply", {
      timeout: 60_000,
    });
    await expect(each.locator("#chat-stop")).toBeVisible();
  });
  const steer = `Also add a summary ${tag()}`;
  await composer(page).fill(steer);
  await sendBy(page, "steer");
  await expect(log(page).getByText(steer, { exact: true })).toBeVisible();
  await expect(
    log(page).locator('[data-role="user"]').filter({ hasText: steer }),
    "the running reply took the message",
  ).toHaveAttribute("data-pending", "steered", { timeout: 30_000 });
  await expectWritten(composer(page), "");
  await page.locator("#chat-stop").click();
  await expect(live).toHaveCount(0, { timeout: 30_000 });
});

test("a message sent while the Bot works reaches the reply it is writing, and shows once", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Do the work [[scenario: work]]");
  const live = log(page).locator('article[aria-busy="true"]');
  // The scenario's command runs for about eight seconds.
  await expect(live.locator('[aria-live="polite"]')).toBeVisible({ timeout: 60_000 });
  const steer = `Also add a summary ${tag()}`;
  // Ctrl+Shift+Enter (⌘⇧↵ on Apple devices) joins the work at its next step, whatever Enter does.
  await composer(page).fill(steer);
  await composer(page).press("Control+Shift+Enter");
  const bubble = log(page).locator('[data-role="user"]').filter({ hasText: steer });
  await expect(bubble).toHaveAttribute("data-pending", "steered", { timeout: 30_000 });
  // Hermes hands the message to the model after the command; the fake model repeats it back.
  await expect(
    log(page)
      .locator("article")
      .filter({ hasText: `You also said: ${steer}` }),
    "the reply took the message",
  ).toBeVisible({ timeout: 90_000 });
  await expect(live).toHaveCount(0, { timeout: 60_000 });
  await expect(log(page).getByText(steer, { exact: true }), "shown once, as written").toHaveCount(
    1,
    { timeout: 30_000 },
  );
  await page.reload();
  await expect(log(page).getByText(steer, { exact: true }), "and so in the history").toHaveCount(
    1,
    { timeout: 60_000 },
  );
});

test("Enter changes a long reply's course by default; the reply answers the new message, shown once", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Write it all down [[scenario: long]]");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });
  const correction = `Make it a haiku instead ${tag()}`;
  await say(page, correction);
  const bubble = log(page).locator('[data-role="user"]').filter({ hasText: correction });
  await expect(bubble).toHaveAttribute("data-pending", "redirected", { timeout: 30_000 });
  // Hermes cancels only the model request in flight and answers again; the fake model repeats it.
  await expect(
    log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: ${correction}` }),
    "the reply changed course",
  ).toBeVisible({ timeout: 60_000 });
  await expect(live).toHaveCount(0, { timeout: 60_000 });
  await expect(log(page).getByText(correction, { exact: true }), "shown once").toHaveCount(1, {
    timeout: 30_000,
  });
  await page.reload();
  await expect(
    log(page).getByText(correction, { exact: true }),
    "and so in the history",
  ).toHaveCount(1, { timeout: 60_000 });
});

test("while the Bot works, the menu beside send offers the three ways and the background; files never change its course", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Tidy the notes [[scenario: steps hold]]");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toBeVisible({ timeout: 60_000 });
  const ways = page.locator("[data-how]");
  await composer(page).fill("One more thing");
  await page.locator("#chat-send-menu").click();
  await expect(ways).toHaveCount(4);
  await capture("chat-send-menu", async (each) => {
    await openChat(each);
    await expect(log(each).locator('article[aria-busy="true"]')).toBeVisible({ timeout: 60_000 });
    await composer(each).fill("One more thing");
    await each.locator("#chat-send-menu").click();
    await expect(each.locator("[data-how]")).toHaveCount(4);
  });
  await page.keyboard.press("Escape");
  await page
    .locator('form:has(#composer) input[type="file"]')
    .setInputFiles([{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Milk\n") }]);
  await expect(page.locator('form:has(#composer) [role="status"]')).toHaveCount(0, {
    timeout: 30_000,
  });
  await page.locator("#chat-send-menu").click();
  for (const how of ["queue", "steer", "background"])
    await expect(page.locator(`[data-how="${how}"]`), `${how} takes files`).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
  await expect(
    page.locator('[data-how="redirect"]'),
    "a change of course takes words only",
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await composer(page).fill("");
  await page.locator("#chat-send-menu").click();
  await expect(
    page.locator('[data-how="background"]'),
    "a background request needs words",
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await page.reload();
  await composer(page).fill("");
  await page.locator("#chat-stop").click();
  await expect(live).toHaveCount(0, { timeout: 30_000 });
});

test("the Bot page sets what Enter does while a reply is written", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  try {
    // The choice sits in the Bot page's Details section, open on the page.
    await page.goto(`/bots/${fixtures.bora}/about`);
    const choice = (how: string) => page.locator(`label:has(input[type="radio"][value="${how}"])`);
    await expect(choice("redirect").locator("input")).toBeChecked({ timeout: 30_000 });
    await capture("bot-busy-input", async (each) => {
      await each.goto(`/bots/${fixtures.bora}/about`);
      await expect(
        each.locator('label:has(input[type="radio"][value="redirect"]) input'),
      ).toBeChecked({ timeout: 30_000 });
    });
    const saved = page.waitForResponse((response) =>
      response.url().includes("/rpc/bots/setBusyInput"),
    );
    await choice("queue").click();
    await expect(choice("queue").locator("input"), "the choice shows at once").toBeChecked();
    expect((await saved).ok(), "and is saved").toBe(true);
    await page.reload();
    await expect(choice("queue").locator("input"), "Hermes kept the choice").toBeChecked({
      timeout: 30_000,
    });

    await settleChat(page, fixtures.bora);
    await say(page, "Write it all down [[scenario: long]]");
    const live = log(page).locator('article[aria-busy="true"]');
    await expect(live).toContainText("A long reply", { timeout: 60_000 });
    const later = `After that, a list ${tag()}`;
    await say(page, later);
    const bubble = log(page).locator('[data-role="user"]').filter({ hasText: later });
    await expect(bubble, "Enter queued it").toHaveAttribute("data-pending", "queued", {
      timeout: 30_000,
    });
    await bubble.locator('button[name="take-back"]').click();
    await expect(bubble).toHaveCount(0, { timeout: 30_000 });
    await expectWritten(composer(page), later, { message: "its words come back to the field" });
    await composer(page).fill("");
    await page.locator("#chat-stop").click();
    await expect(live).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await rpc(stack, "bots/setBusyInput", { botId: fixtures.bora, mode: "redirect" }, cookies);
  }
});

test("a message queued behind the reply waits under it and runs as its own turn; a queued one can be taken back", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Write it all down [[scenario: long]]");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });
  const bubble = (text: string) =>
    log(page).locator('[data-role="user"]').filter({ hasText: text });
  const takeBack = (text: string) => bubble(text).locator('button[name="take-back"]');

  // Alt+Enter queues; taking the message back puts its words in the field again.
  const dropped = `Never mind this ${tag()}`;
  await composer(page).fill(dropped);
  await composer(page).press("Alt+Enter");
  await expect(takeBack(dropped)).toBeVisible({ timeout: 30_000 });
  await takeBack(dropped).focus();
  await page.keyboard.press("Enter");
  await expect(bubble(dropped)).toHaveCount(0, { timeout: 30_000 });
  await expectWritten(composer(page), dropped);

  // The send menu queues as well; the queue is Hermes's, so another page sees the message waiting.
  const next = `Then say this ${tag()}`;
  await composer(page).fill(next);
  await sendBy(page, "queue");
  await expect(takeBack(next)).toBeVisible({ timeout: 30_000 });
  await capture("chat-queued", async (each) => {
    await openChat(each);
    await expect(
      log(each)
        .locator('[data-role="user"]')
        .filter({ hasText: next })
        .locator('button[name="take-back"]'),
    ).toBeVisible({ timeout: 30_000 });
  });

  // Once the long reply ends, the queued message runs as its own turn and shows once, sent.
  const reply = log(page)
    .locator("article")
    .filter({ hasText: `Fake reply: ${next}` });
  await expect(reply).toBeVisible({ timeout: 120_000 });
  await expect(bubble(next)).toHaveCount(1);
  await expect(takeBack(next)).toHaveCount(0);
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
});

test("a queued message is edited or sent into the reply now, and a request done in the background answers in its own card", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Write it all down [[scenario: long]]");
  const live = log(page).locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });
  const bubble = (text: string) =>
    log(page).locator('[data-role="user"]').filter({ hasText: text });

  // Editing a queued message puts its words in the field; sending the edit queues it again.
  const draft = `Draft words ${tag()}`;
  const final = `Final words ${tag()}`;
  await composer(page).fill(draft);
  await composer(page).press("Alt+Enter");
  await expect(bubble(draft).locator('button[name="edit-queued"]')).toBeVisible({
    timeout: 30_000,
  });
  await bubble(draft).locator('button[name="edit-queued"]').click();
  await expectWritten(composer(page), draft);
  await composer(page).fill(final);
  await composer(page).press("Enter");
  await expect(bubble(draft)).toHaveCount(0, { timeout: 30_000 });
  await expect(bubble(final), "the edit waits in the queue").toHaveAttribute(
    "data-pending",
    "queued",
    { timeout: 30_000 },
  );
  await expectWritten(composer(page), "");

  // Send now hands the waiting message to the reply being written.
  await bubble(final).locator('button[name="send-now"]').click();
  await expect(bubble(final), "the running reply took it").toHaveAttribute(
    "data-pending",
    "steered",
    { timeout: 30_000 },
  );
  await expect(bubble(final)).toHaveCount(1);
  await page.locator("#chat-stop").click();
  await expect(live).toHaveCount(0, { timeout: 30_000 });

  // A request done in the background shows while it runs and comes back with its result.
  const request = `Count the notes ${tag()}`;
  await say(page, `/background ${request}`);
  const card = log(page).locator('section[data-aside="background"]').filter({ hasText: request });
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(composer(page), "the chat stays free").toBeEnabled();
  await expect(card).toContainText(`Fake reply: ${request}`, { timeout: 90_000 });
  await capture("chat-background", async (each) => {
    await openChat(each);
    await expect(
      log(each).locator('section[data-aside="background"]').filter({ hasText: request }),
      "another page sees the result too",
    ).toContainText(`Fake reply: ${request}`, { timeout: 30_000 });
  });
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/topic=bg_/);
  await page.goBack();
  await log(page)
    .locator('section[data-aside="background"]')
    .filter({ hasText: request })
    .getByRole("button")
    .click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await expect(card, "a dismissed card stays closed").toHaveCount(0);
});

test("files go with a message: a picture and a document, picked or dropped", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  const picture = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.locator('form:has(#composer) input[type="file"]').setInputFiles([
    { name: "dot.png", mimeType: "image/png", buffer: picture },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Milk, eggs, bread\n") },
  ]);
  const strip = page.locator("form:has(#composer) ul li");
  await expect(strip).toHaveCount(2);
  await expect(page.locator('form:has(#composer) [role="status"]')).toHaveCount(0, {
    timeout: 30_000,
  });
  await capture("chat-attachments", async (each) => {
    await openChat(each);
    await each
      .locator('form:has(#composer) input[type="file"]')
      .setInputFiles([
        { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Milk\n") },
      ]);
    await expect(each.locator('form:has(#composer) [role="status"]')).toHaveCount(0, {
      timeout: 30_000,
    });
  });
  const text = `Here is the list ${tag()}`;
  await say(page, text);
  const sent = log(page).locator('[data-role="user"]').filter({ hasText: text }).last();
  await expect(sent.locator("img")).toBeVisible({ timeout: 30_000 });
  await expect(sent).toContainText(/notes( \(\d+\))?\.txt/);
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
  await page.reload();
  const stored = log(page).locator('[data-role="user"]').filter({ hasText: text }).last();
  await expect(stored).toContainText(/notes( \(\d+\))?\.txt/, { timeout: 60_000 });
  // Both are kept in the Bot's folder of the working folder, and the chat shows that picture rather
  // than the copy Hermes clears after a day (named `upload_...`).
  await expect(stored.locator('[data-picture^="dot"] img')).toBeVisible({ timeout: 30_000 });
  await expect(
    stored,
    "the stored message shows the person's words, not Hermes's notes",
  ).not.toContainText("Attached Context");

  // Beside a wide chat the document opens in the side panel as a file of the working folder, with
  // its Files page, and the picture in the lightbox.
  await page.setViewportSize({ width: 1280, height: 800 });
  await stored.locator("[data-attached]").click();
  const reader = page.locator("aside[data-chat-panel] [data-panel-reader]");
  await expect(reader).toContainText("Milk, eggs, bread", { timeout: 60_000 });
  const full = page.locator("aside[data-chat-panel] [data-panel-full]");
  await expect(full).toBeVisible();
  const href = await full.getAttribute("href");
  if (!href) throw new Error("Missing Files link");
  const file = new URL(href, page.url());
  expect(file.pathname).toBe("/files/view");
  expect(file.searchParams.get("path")).toMatch(
    new RegExp(`^bots/${fixtures.bora}/uploads/notes( \\(\\d+\\))?\\.txt$`),
  );
  await stored.locator("[data-picture]").click();
  const lightbox = page.locator("dialog[data-lightbox]");
  await expect(lightbox.locator("img[data-lightbox-image]")).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
});

test("a draft stays on the device per Bot, a link can bring one, and the last message can be edited and sent again", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  const draft = `Half a thought ${tag()}`;
  await composer(page).fill(draft);
  await page.reload();
  await expectWritten(composer(page), draft, { timeout: 60_000 });

  // What a `novogent://bots/<id>?text=` link opens: the text waits unsent and leaves the address.
  const brought = `From a link ${tag()}`;
  await page.goto(`/bots/${fixtures.bora}?text=${encodeURIComponent(brought)}`);
  await expectWritten(composer(page), brought, { timeout: 60_000 });
  await expect(page).not.toHaveURL(/[?&]text=/);
  await page.reload();
  await expectWritten(composer(page), brought, { timeout: 60_000 });
  await composer(page).fill("");

  const first = `Plan a trip ${tag()}`;
  await say(page, first);
  await expect(
    log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: ${first}` })
      .last(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
  const bubble = log(page).locator('[data-role="user"]').filter({ hasText: first }).last();
  await bubble.hover();
  await bubble.locator("button").first().click();
  await expectWritten(composer(page), first);
  // Editing ends with the caret placed after the text a frame later; typing before it lands would
  // add to the old words instead of replacing them.
  await expect(composer(page)).toBeFocused();
  const edited = `Plan a short trip ${tag()}`;
  await composer(page).fill(edited);
  await composer(page).press("Enter");
  await expect(
    log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: ${edited}` })
      .last(),
  ).toBeVisible({
    timeout: 60_000,
  });
});

test("on a wide screen another Bot's chat opens beside this one, answers on its own and closes", async ({
  page,
  capture,
}) => {
  // Two chats need the room of a wide window; the capture's narrow page has the same.
  const openBeside = async (each: Page) => {
    await each.setViewportSize({ width: 1440, height: 900 });
    await openChat(each);
    await each.locator("#chat-menu").click();
    await each.locator('[data-item="beside"]').click();
    await each.locator(`[data-beside="${fixtures.ada}"]`).click();
    await expect(each).toHaveURL((url) => url.searchParams.get("with") === fixtures.ada);
    await expect(each.locator("#composer-beside")).toBeVisible({ timeout: 60_000 });
  };
  await settleChat(page, fixtures.bora);
  await settleChat(page, fixtures.ada);
  await openBeside(page);
  await expect(composer(page)).toBeVisible();
  await capture("chat-beside", openBeside);

  const words = `Beside ${tag()}`;
  const beside = page.locator("#composer-beside");
  await beside.fill(words);
  await beside.press("Enter");
  await expect(
    page
      .getByRole("log")
      .nth(1)
      .locator("article")
      .filter({ hasText: `Fake reply: ${words}` }),
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    page.getByRole("log").first().locator("article").filter({ hasText: words }),
    "the reply lands in the chat beside, not in bora's",
  ).toHaveCount(0);

  await page.locator("[data-close-beside]").click();
  await expect(page).not.toHaveURL(/with=/);
  await expect(page.locator("#composer-beside")).toHaveCount(0);
});

test("new topics with the same Bot open beside its chat, up to five, each keeping its own column", async ({
  page,
  stack,
}) => {
  await settleChat(page, fixtures.bora);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openChat(page);
  const columns = page.locator("[data-chat-column]");
  const beside = () => (new URL(page.url()).searchParams.get("with") ?? "").split(",");
  const pinned = async () => {
    const cookies = await page.context().cookies();
    const topics = (await rpc(stack, "topics/list", { botId: fixtures.bora }, cookies)) as {
      pinned: boolean;
    }[];
    return topics.filter((topic) => topic.pinned).length;
  };
  const made = new Set<string>();
  const keep = () => {
    for (const each of beside()) if (each.includes("/")) made.add(each.split("/")[1] ?? "");
  };
  try {
    for (const count of [2, 3, 4, 5]) {
      await page.locator("#chat-menu").click();
      await page.locator('[data-item="beside"]').click();
      await page.locator('[data-action="beside-new-topic"]').click();
      await expect(columns).toHaveCount(count, { timeout: 60_000 });
      keep();
      await expect(columns.last().getByRole("textbox").last()).toBeFocused();
      await expect(columns.last()).toBeInViewport();
    }
    expect(made.size, "each column is a topic of its own").toBe(4);
    await page.locator("#chat-menu").click();
    await expect(page.locator('[data-item="find"]')).toBeVisible();
    await expect(page.locator('[data-item="beside"]'), "five is the most").toHaveCount(0);
    await page.keyboard.press("Escape");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const found = await scanAccessibility(page);
      expect(found, describeViolations(found)).toEqual([]);
    }

    // The second column answers alone, beside its own Bot's main chat.
    const words = `Column ${tag()}`;
    await page.locator("#composer-beside").fill(words);
    await page.locator("#composer-beside").press("Enter");
    const reply = (at: number) =>
      columns
        .nth(at)
        .locator("article")
        .filter({ hasText: `Fake reply: ${words}` });
    await expect(reply(1)).toBeVisible({ timeout: 60_000 });
    await expect(reply(0)).toHaveCount(0);

    // A new topic from a column's own list takes that column; the others stay.
    const before = beside();
    await columns.nth(2).locator('[data-menu="topics"]').click();
    const pins = await pinned();
    await expect(
      page.locator('[data-topics-panel] a[data-topic]:not([data-topic="main"])').nth(pins),
      "the topic just talked in stands first under the pinned ones",
    ).toHaveAttribute("data-topic", before[0]?.split("/")[1] ?? "");
    await page.locator('[data-topics-panel] [data-action="new-topic"]').click();
    await expect.poll(() => beside()[1], { timeout: 60_000 }).not.toBe(before[1]);
    keep();
    expect(beside().filter((_, at) => at !== 1)).toEqual(before.filter((_, at) => at !== 1));

    await columns.nth(1).locator("[data-close-beside]").click();
    await expect(columns).toHaveCount(4);
    expect(beside()).not.toContain(before[0]);
  } finally {
    const cookies = await page.context().cookies();
    for (const topic of made)
      await rpc(stack, "topics/archive", { botId: fixtures.bora, topic, archived: true }, cookies);
  }
});

test("a reply takes a quick reaction, swaps it for any emoji and drops it from its mark", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  const asked = `react ${tag()}`;
  await say(page, asked);
  const reply = log(page).locator("article", { hasText: `Fake reply: ${asked}` });
  await expect(reply).toBeVisible({ timeout: 60_000 });
  const react = reply.getByRole("button", { name: /^(React|Tepki ver)$/ });
  const picker = page.getByRole("dialog", { name: /^(React|Tepki ver)$/ });
  const mine = reply.locator('[data-reaction="mine"]');

  const accessible = async () => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const found = await scanAccessibility(page);
      expect(found, describeViolations(found)).toEqual([]);
    }
    await page.emulateMedia({ colorScheme: null });
  };

  await react.click({ timeout: 60_000 });
  const quick = picker.locator("button[aria-pressed]").first();
  await expect(quick).toBeVisible();
  await accessible();
  const first = (await quick.textContent()) ?? "";
  await quick.click();
  await expect(mine).toHaveText(first, { timeout: 30_000 });

  // Every emoji comes from the Emojibase files the web app serves itself.
  await react.click();
  await picker.getByRole("button", { name: /^(All emoji|Tüm emojiler)$/ }).click();
  await expect(picker.getByRole("gridcell").first()).toBeVisible({ timeout: 30_000 });
  await accessible();
  await picker.getByRole("searchbox").fill("rocket");
  // Results keep their groups' order, so the astronaut (tagged rocket) comes first.
  await picker.getByRole("gridcell", { name: "Rocket", exact: true }).click({ timeout: 30_000 });
  await expect(picker).toHaveCount(0);
  await expect(mine).toHaveCount(1);
  await expect(mine).not.toHaveText(first, { timeout: 30_000 });

  await mine.getByRole("button").click();
  await expect(mine).toHaveCount(0, { timeout: 30_000 });
});

test("a reply is pinned, listed from the chat menu, shown in the chat and unpinned", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  const asked = `pin ${tag()}`;
  await say(page, asked);
  const reply = log(page).locator("article", { hasText: `Fake reply: ${asked}` });
  await expect(reply).toBeVisible({ timeout: 60_000 });
  const pin = reply.getByRole("button", { name: /^(Pin|Sabitle)$/ });
  const unpin = reply.getByRole("button", { name: /^(Unpin|Sabitlemeyi kaldır)$/ });
  await pin.click({ timeout: 60_000 });
  await expect(unpin).toBeVisible({ timeout: 30_000 });

  // In the wide frame the pins open in the side panel; on a phone (the capture) in the drawer.
  await page.locator("#chat-menu").click();
  await page.locator('[data-item="pins"]').click();
  const panel = page.locator('aside[data-chat-panel="pins"]');
  const pinned = panel.locator("[data-pin]", { hasText: `Fake reply: ${asked}` });
  await expect(pinned).toBeVisible();
  await capture("chat-pins", async (each) => {
    await openChat(each);
    await each.locator("#chat-menu").click();
    await each.locator('[data-item="pins"]').click();
    await expect(each.locator("dialog[open] [data-pin]").first()).toBeVisible();
  });
  await pinned.locator('button[name="show"]').click();
  await expect(reply).toBeFocused();
  await panel.locator("[data-close-panel]").click();
  await expect(panel).toHaveCount(0);

  await unpin.click();
  await expect(pin).toBeVisible({ timeout: 30_000 });
});

test("a pin far back in a topic is read in and scrolled to, and the Bot Chat never lists it", async ({
  page,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const topic = (await rpc(stack, "topics/create", { botId: fixtures.bora }, cookies)) as {
    id: string;
  };
  try {
    await page.goto(`/bots/${fixtures.bora}?topic=${topic.id}`);
    await expect(composer(page)).toBeVisible({ timeout: 60_000 });
    const asked = `far ${tag()}`;
    await say(page, asked);
    const reply = log(page).locator("article", { hasText: `Fake reply: ${asked}` });
    await expect(reply).toBeVisible({ timeout: 60_000 });
    await reply.getByRole("button", { name: /^(Pin|Sabitle)$/ }).click({ timeout: 60_000 });
    await expect(reply.getByRole("button", { name: /^(Unpin|Sabitlemeyi kaldır)$/ })).toBeVisible({
      timeout: 30_000,
    });

    // More turns than the chat first draws, so the pinned reply opens out of the thread. Each waits
    // for the reply before it: Hermes runs one person's queued messages as a single turn.
    // Two digits each: "later 1" followed by a time such as "09:49" would read as "later 10".
    const later = `later ${tag()}`;
    for (let turn = 0; turn < 24; turn++) {
      const text = `${later} ${String(turn).padStart(2, "0")}`;
      await rpc(
        stack,
        "bots/send",
        { botId: fixtures.bora, topic: topic.id, text, how: "queue" },
        cookies,
      );
      await expect(log(page)).toContainText(`Fake reply: ${text}`, { timeout: 30_000 });
    }
    await page.reload();
    await expect(log(page)).toContainText(`Fake reply: ${later} 23`, { timeout: 60_000 });
    await expect(reply, "the pinned reply is not drawn yet").toHaveCount(0);

    await page.locator("#chat-menu").click();
    await page.locator('[data-item="pins"]').click();
    const panel = page.locator('aside[data-chat-panel="pins"]');
    await panel
      .locator("[data-pin]", { hasText: `Fake reply: ${asked}` })
      .locator('button[name="show"]')
      .click();
    await expect(reply).toBeFocused({ timeout: 30_000 });
    await expect(reply).toBeInViewport();

    const botChat = (await rpc(stack, "pins/list", { botId: fixtures.bora }, cookies)) as {
      text: string;
    }[];
    expect(botChat.map((pin) => pin.text)).not.toContain(`Fake reply: ${asked}`);
  } finally {
    await rpc(
      stack,
      "topics/archive",
      { botId: fixtures.bora, topic: topic.id, archived: true },
      cookies,
    );
  }
});

test("a reply draws maths, a diagram and a live page whose button prompts the Bot out of sight", async ({
  page,
}) => {
  // The page tries to read the app's cookie (its frame has no origin of the app's) and has a button
  // that prompts the Bot the way Hermes teaches widgets to.
  const dir = join(workingFolder(), "novogent-scratch");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "smoke-card.html"),
    `<!doctype html><html><head><title>Card</title></head><body><p id="probe"></p>
<button data-hermes-send="card ping">Ping</button>
<script>var p=document.getElementById("probe");try{p.textContent="read:"+String(parent.document.cookie)}catch(e){p.textContent="blocked"}</script>
</body></html>`,
  );
  await settleChat(page, fixtures.bora);
  const asked = `rich ${tag()}`;
  await composer(page).fill(
    `${asked} $E=mc^2$\n\n\`\`\`mermaid\ngraph TD; A-->B\n\`\`\`\n\n::preview{file="novogent-scratch/smoke-card.html"}`,
  );
  await composer(page).press("Enter");
  const reply = log(page).locator("article", { hasText: `Fake reply: ${asked}` });
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply.locator("[data-math] math")).toBeVisible({ timeout: 30_000 });
  await expect(reply.locator('[data-diagram="drawn"] img')).toBeVisible({ timeout: 30_000 });
  const card = reply.locator('[data-preview="smoke-card.html"] iframe');
  await expect(card).toBeVisible({ timeout: 30_000 });
  const frame = card.contentFrame();
  await expect(frame.locator("#probe")).toHaveText("blocked");

  await frame.getByRole("button", { name: "Ping" }).click();
  await expect(log(page)).toContainText("Fake reply: card ping", { timeout: 60_000 });
  await expect(log(page).locator('[data-role="user"]', { hasText: "card ping" })).toHaveCount(0);

  // Full screen is a lightbox inside the app's window, drawing the page again, and it closes.
  const full = reply.locator('[data-preview="smoke-card.html"] [data-preview-full]');
  await full.click();
  const lightbox = page.locator("dialog[data-lightbox]");
  await expect(lightbox.locator("iframe").contentFrame().locator("#probe")).toHaveText("blocked");
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  await expect(full).toBeFocused();
});

test("a diagram in a reply fetches no address it names, and one with a picture shows as its source", async ({
  page,
  stack,
}) => {
  const leak = `${new URL(stack.web).origin}/leak`;
  const fetched: string[] = [];
  // A request the drawing's own policy stops never gets as far as this handler.
  await page.route(`${leak}**`, (route) => {
    fetched.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  const picture = `$$x$$ <img src='${leak}?alias'>`;
  const escaped = picture.replaceAll(
    /[$<]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
  const css = `rect{mask-image:url(${leak}?css)}`;
  const sources = [
    `flowchart LR\nA@{ img: "${leak}?node", label: "x" } --> B`,
    `%%{init: ${JSON.stringify({ themeCSS: css })}}%%\ngraph TD; A-->B`,
    `sequenceDiagram\nA->>B: $$x$$ <img src='${leak}?label'>`,
    `sequenceDiagram\nparticipant A@{ "alias": "${escaped}" }\nA->>B: hello`,
  ];
  await settleChat(page, fixtures.bora);
  // The development model repeats 200 characters of a message, so each diagram gets its own.
  for (const [index, source] of sources.entries()) {
    const asked = `diagram ${tag()}`;
    const message = `${asked}\n\n\`\`\`mermaid\n${source}\n\`\`\``;
    expect(message.length, "the reply repeats the whole diagram").toBeLessThanOrEqual(200);
    await say(page, message);
    const diagram = log(page)
      .locator("article", { hasText: `Fake reply: ${asked}` })
      .locator("[data-diagram]");
    await expect(diagram).toHaveAttribute("data-diagram", index === 0 ? "source" : "drawn", {
      timeout: 60_000,
    });
    if (index === 0) await expect(diagram.locator("pre")).toContainText("img:");
    // A message that arrives as a reply ends is not sent, so the next one waits for the end.
    await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 60_000 });
  }
  expect(fetched, "no diagram reaches an address").toEqual([]);
});

test("find in chat counts matches, steps through them both ways and closes with Escape", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await page.keyboard.press("ControlOrMeta+f");
  const field = page.locator("#chat-find");
  await expect(field).toBeFocused();
  await field.fill("fake reply");
  const count = page.locator('[role="search"]:has(#chat-find) [role="status"]');
  await expect(count).toContainText(/\d/, { timeout: 30_000 });
  const before = await count.textContent();
  await field.press("Enter");
  await expect(count).not.toHaveText(before ?? "");
  // The match stands in view once the chat has read its older messages, not only counted.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [match] = CSS.highlights.get("chat-find-current") ?? [];
        if (!(match instanceof Range)) return false;
        const { top, bottom } = match.getBoundingClientRect();
        return top > 0 && bottom < window.innerHeight;
      }),
    )
    .toBe(true);
  await capture("chat-find", async (each) => {
    await openChat(each);
    await each.keyboard.press("ControlOrMeta+f");
    await each.locator("#chat-find").fill("fake reply");
    await expect(each.locator('[role="search"]:has(#chat-find) [role="status"]')).toContainText(
      /\d/,
      {
        timeout: 30_000,
      },
    );
  });
  await field.press("Escape");
  await expect(page.locator("#chat-find")).toHaveCount(0);
  await expect(composer(page)).toBeFocused();
});

test("the chat exports as a file named after it with secrets hidden unless turned off, and its info says what it runs on and costs", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  const secret = `ghp_${randomBytes(15).toString("hex")}`;
  await say(page, `export ${secret}`);
  await expect(log(page)).toContainText(`Fake reply: export`, { timeout: 60_000 });
  await expect(log(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  const exported = async (json: boolean) => {
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="export"]').click();
    const sheet = exportSheet(page);
    await expect(sheet).toBeVisible();
    if (json) {
      await sheet.getByText("JSON", { exact: true }).click();
      await sheet.getByRole("switch").click();
      await expect(sheet.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    }
    const downloading = page.waitForEvent("download");
    await sheet.locator('[data-export="save"]').click();
    const file = await downloading;
    await expect(sheet, "the sheet closes once the file is saved").toBeHidden();
    return {
      name: file.suggestedFilename(),
      text: await readFile((await file.path()) ?? "", "utf8"),
    };
  };
  const markdown = await exported(false);
  expect(markdown.name, "named after the Bot and the chat").toMatch(/^.+ - .+\.md$/);
  expect(markdown.text).toContain("Fake reply:");
  expect(markdown.text, "secrets are hidden by default").not.toContain(secret);
  const json = await exported(true);
  expect(json.name).toMatch(/\.json$/);
  expect(JSON.stringify(JSON.parse(json.text)), "shown when the person turns hiding off").toContain(
    secret,
  );
  await capture("chat-export", async (each) => {
    await openChat(each);
    await each.locator("#chat-menu").click();
    await each.locator('[data-item="export"]').click();
    await expect(exportSheet(each)).toBeVisible();
  });

  // A reply in this run gives Hermes a measured speed; a restarted Hermes has none stored.
  const asked = `speed ${tag()}`;
  await say(page, asked);
  await expect(log(page)).toContainText(`Fake reply: ${asked}`, { timeout: 60_000 });
  await expect(log(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  // In the wide frame the info opens in the side panel; on a phone (the capture) in the drawer.
  await page.locator("#chat-menu").click();
  await page.locator('[data-item="info"]').click();
  const panel = page.locator('aside[data-chat-panel="info"]');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/novogent/i);
  // The fake model declares a price, so Hermes estimates the chat's cost in dollars.
  await expect(panel).toContainText(/\$\s?\d/);
  await expect(panel).toContainText(/Saniyede [\d.,]+ token|[\d.,]+ tokens a second/);
  // The fake model's route has no cache lifetime Hermes knows, so the row says so.
  await expect(panel).toContainText(/İstem önbelleği|Prompt cache/);
  await capture("chat-info", async (each) => {
    await openChat(each);
    await each.locator("#chat-menu").click();
    await each.locator('[data-item="info"]').click();
    await expect(each.locator("dialog[open]")).toBeVisible();
  });
  await panel.locator("[data-close-panel]").click();
  await expect(panel).toHaveCount(0);
});

test("the header's thinking menu opens the model sheet, and the composer's \"+\" the Bot's connections", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  // The offer to turn notifications on is a dialog too, and may show beside the sheet.
  const sheet = page.locator("dialog[open]");
  await page.locator("#chat-menu").click();
  await page.locator('[role="menuitem"][data-tool="thinking"]').click();
  await page.locator('[data-action="change-model"]').click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  // The message box says the model and the level, and changes both.
  const chip = page.locator('[data-chip="model"]');
  await chip.click();
  await page.locator('[role="menuitem"][data-thinking="quick"]').click();
  await expect(chip).toContainText(/Quick|Hızlı/, { timeout: 30_000 });
  await chip.click();
  await page.locator('[role="menuitem"][data-thinking="auto"]').click();
  await chip.click();
  await page.locator('[data-action="change-model"]').click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.locator('[data-composer="add"]').click();
  await page.locator('[data-composer="connections"]').click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/connections$`), {
    timeout: 30_000,
  });
});

test("the chat's focus ring follows the keyboard: a press inside the chat hides it and a key brings it back", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  // Safari gives a tapped button's focus to the chat log, where a closed picture hands it back.
  await log(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(log(page)).toHaveCSS("outline-style", "solid");
  await log(page).click({ position: { x: 4, y: 4 } });
  await expect(log(page)).toBeFocused();
  await expect(log(page)).toHaveCSS("outline-style", "none");
  await page.keyboard.press("ArrowUp");
  await expect(log(page)).toHaveCSS("outline-style", "solid");
});

test("states this run cannot reach are named", async ({ page: _page }, info) => {
  unreached(
    info,
    "chat-empty",
    "every development Bot's chat keeps earlier messages; an empty one needs a new Bot, which this spec does not create",
  );
  unreached(
    info,
    "chat-info-cache-warm",
    "the fake model reports no cached tokens and its route has no cache lifetime, so Hermes sends no warm-until or hit share",
  );
  unreached(
    info,
    "chat-info-cost-included",
    "only a plan-billed service (a subscription sign-in) makes Hermes book a chat as included; the development Hermes has none",
  );
});
