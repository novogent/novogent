import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { expectWritten } from "../../src/chat.ts";
import { unreached } from "../../src/capture.ts";
import { choose, selectNamed } from "../../src/controls.ts";
import { devHermesHome } from "../../src/paths.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Group chats on the development Hermes: the main Bot, ada and bora in one conversation, each
// answering in its own copy of the room with its own profile. The fake model answers a member with
// the start of the request Hermes handed it ("Fake reply: [Discussion: …] You are @<handle>…"), or
// plays a scripted turn for "[[scenario: <name>]]" (scripts/dev/fake-model.mjs). ada and bora each
// get one memory entry of their own before the run, taken away after it; Hermes reads memory when
// a member's session starts, so it is written before the group exists.

const tag = Date.now().toString(36);
const NAME = `Smoke group ${tag}`;
const RENAMED = `Planning ${tag}`;
const composer = (page: Page) => page.locator("#group-composer");
const log = (page: Page) => page.getByRole("log");
/** A Bot's check row on the new group screen: the label around its (visually hidden) box. */
const pick = (page: Page, bot: string) =>
  page.locator("label", { has: page.locator(`input[data-member="${bot}"]`) });

let groupId = "";

/** One fact only that Bot remembers, found again by the fake model's `recall` scenario. */
const FACTS = { ada: `Codeword: amber-${tag}`, bora: `Codeword: cobalt-${tag}` } as const;
const memoriesOf = (bot: string) => join(devHermesHome, "profiles", bot, "memories");
const before = new Map<string, string[]>();

test.beforeAll(() => {
  for (const [bot, fact] of Object.entries(FACTS)) {
    const memories = memoriesOf(bot);
    const files = existsSync(memories) ? readdirSync(memories) : [];
    // Hermes locks a memory file through a sibling `.lock` file and leaves that file behind.
    const remembered = files.filter((name) => !name.endsWith(".lock"));
    if (remembered.length > 0)
      throw new Error(`${bot} already remembers something: ${remembered.join(", ")}`);
    before.set(bot, files);
    mkdirSync(memories, { recursive: true });
    writeFileSync(join(memories, "MEMORY.md"), fact);
  }
});

test.afterAll(() => {
  for (const [bot, files] of before) {
    const memories = memoriesOf(bot);
    for (const name of existsSync(memories) ? readdirSync(memories) : []) {
      if (!files.includes(name)) rmSync(join(memories, name), { force: true });
    }
  }
});

async function openGroup(page: Page): Promise<void> {
  await page.goto(`/groups/${groupId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

async function send(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
  // A mention shows as the Bot's face and name, without the "@".
  await expect(log(page).locator('[data-role="user"]').last()).toContainText(
    text.replace(/(^|\s)@/g, "$1").slice(0, 12),
  );
}

/** The round is over: Hermes runs no member's turn and the Stop button is gone. */
async function settled(page: Page): Promise<void> {
  await expect(page.locator("#group-send")).toBeVisible({ timeout: 120_000 });
}

test.describe.configure({ mode: "serial" });

test("a new group: pick Bots by keyboard, name it, and its conversation opens", async ({
  page,
  capture,
}) => {
  await page.goto("/");
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  // "+" offers a new group from two Bots on.
  await page.locator('[data-menu="new"]').first().click();
  await page.locator('[data-action="new-group"]').click();
  await expect(page).toHaveURL(/\/groups\/new$/);
  // The menu hands focus back to "+" once it has closed; picking by keyboard starts after that.
  await expect(page.locator('[data-action="new-group"]')).toHaveCount(0);

  const ada = page.locator(`input[data-member="${fixtures.ada}"]`);
  await expect(ada).toBeAttached({ timeout: 60_000 });
  const create = page.locator('button[type="submit"]').last();
  await expect(create).toBeDisabled();
  await ada.focus();
  await page.keyboard.press("Space");
  await expect(ada).toBeChecked();
  await pick(page, fixtures.bora).click();
  await pick(page, fixtures.main).click();
  await expect(page.locator(`input[data-member="${fixtures.main}"]`)).toBeChecked();
  await expect(create).toBeEnabled();

  await capture("new-group", async (each) => {
    await each.goto("/groups/new");
    await pick(each, fixtures.ada).click({ timeout: 60_000 });
    await pick(each, fixtures.bora).click();
    await expect(each.locator(`input[data-member="${fixtures.bora}"]`)).toBeChecked();
  });

  await page.locator("#group-name").fill(NAME);
  await create.click();
  await expect(page).toHaveURL(/\/groups\/g-[a-z0-9]+$/, { timeout: 60_000 });
  groupId = new URL(page.url()).pathname.split("/").pop() ?? "";
  await expect(page.locator("#group-introduce")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#group-title")).toContainText(NAME);

  await capture("group-empty", async (each) => {
    await openGroup(each);
    await expect(each.locator("#group-introduce")).toBeVisible({ timeout: 60_000 });
  });
});

test("naming nobody asks all three, each as itself; @ asks one, and its steps stay with its reply", async ({
  page,
  capture,
}) => {
  await openGroup(page);
  // The @ picker: everyone first, Esc closes it.
  await composer(page).fill("@");
  const picker = page.getByRole("listbox");
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("option").first()).toHaveAttribute("data-option", "everyone");
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();

  // Nobody named: every member answers, each in its own copy of the group with its own profile.
  // The fake model's reply starts with the request Hermes handed that member, "You are @<handle>,
  // one participant"; the chat draws a mention as the Bot's face and name, without the "@".
  await send(page, "Hello everyone, one line each please");
  const handed = /You are @?(.+?), one participant/;
  for (const bot of [fixtures.ada, fixtures.bora, fixtures.main]) {
    await expect(log(page).locator(`section[data-speaker="${bot}"]`).last()).toContainText(handed, {
      timeout: 120_000,
    });
  }
  const prompts = await Promise.all(
    [fixtures.ada, fixtures.bora, fixtures.main].map(async (bot) => {
      // The words alone: the drawn text breaks the line around a mention's face.
      const text = await log(page).locator(`section[data-speaker="${bot}"]`).first().textContent();
      return handed.exec(text ?? "")?.[1] ?? "";
    }),
  );
  expect(new Set(prompts).size).toBe(3);
  // Their replies mention one another, so the rounds run until Hermes pauses them; Continue goes on.
  await expect(page.locator('[data-note="paused"]')).toHaveCount(1, { timeout: 120_000 });
  await page.locator("#group-continue").click();
  await expect(page.locator('[data-note="paused"]')).toHaveCount(2, { timeout: 180_000 });
  await settled(page);

  // "@" then the arrow keys and Enter pick ada; only ada answers, with its steps.
  await composer(page).pressSequentially("@ad");
  await expect(picker.locator(`[data-option="${fixtures.ada}"]`)).toBeVisible();
  await page.keyboard.press("Enter");
  await expectWritten(composer(page), /^@\S+ $/);
  await composer(page).pressSequentially("tidy the notes [[scenario: steps]]");
  await page.keyboard.press("Enter");
  const adaSection = log(page).locator(`section[data-speaker="${fixtures.ada}"]`).last();
  await expect(adaSection).toContainText("Here is what I found.", { timeout: 120_000 });
  await settled(page);
  await expect(log(page).locator("section[data-speaker]").last()).toHaveAttribute(
    "data-speaker",
    fixtures.ada,
  );
  const steps = adaSection.locator("button[aria-expanded]").last();
  await expect(steps).toBeVisible({ timeout: 30_000 });
  // The stored reply replaces the live one once it is saved, and with it the button in focus.
  await expect(async () => {
    if ((await steps.getAttribute("aria-expanded")) !== "true") {
      await steps.focus();
      await page.keyboard.press("Enter");
    }
    await expect(steps).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });

  await capture("group-conversation", async (each) => {
    await openGroup(each);
    await expect(
      log(each)
        .locator(`section[data-speaker="${fixtures.ada}"]`)
        .last()
        .getByText("Here is what I found."),
    ).toBeVisible({ timeout: 60_000 });
  });
});

test("a finished round folds what Bots said to each other and names who had nothing to add", async ({
  page,
}) => {
  await openGroup(page);
  await send(page, "Find a hall [[scenario: talk ada bora]]");
  const fold = log(page).locator("[data-fold]").last();
  await expect(fold).toHaveAttribute("data-fold", "3", { timeout: 120_000 });
  await expect(log(page).getByText("The hall is booked for Friday.")).toBeVisible();
  await expect(log(page).locator('[data-note="quiet"]').last()).toHaveAttribute(
    "data-bots",
    fixtures.main,
  );
  await page.reload();
  await expect(fold).toHaveAttribute("data-fold", "3", { timeout: 60_000 });
  const inside = fold.getByText("take the venue");
  await expect(inside).toBeHidden();
  await fold.locator("button").first().press("Enter");
  await expect(inside).toBeVisible();
});

test("the group's notes are written, reach the next member's request and go back", async ({
  page,
  capture,
}) => {
  const openNotes = async (each: Page) => {
    await each.goto(`/groups/${groupId}?view=notes`);
    await expect(each.locator('[data-action="edit-notes"]')).toBeVisible({ timeout: 60_000 });
  };
  // A word only the notes hold: Hermes also reads every AGENTS.md above its workspace, whose lines
  // would answer an ordinary one.
  const event = `launch-${tag}`;
  await openNotes(page);
  await capture("group-notes-empty", openNotes);
  await page.locator('[data-action="edit-notes"]').click();
  await page.locator("#group-notes-editor").fill(`## Decided\n\n- The ${event} is on Friday`);
  await page.locator('[data-action="save-notes"]').click();
  const notes = page.locator("[data-group-notes]");
  await expect(notes).toContainText(`The ${event} is on Friday`);
  await capture("group-notes", openNotes);
  await page.locator('[data-action="edit-notes"]').click();
  await page.locator("#group-notes-editor").fill(`## Decided\n\n- The ${event} is on Monday`);
  await page.locator('[data-action="save-notes"]').click();
  await expect(notes).toContainText("Monday");
  await page.locator('[data-action="undo-notes"]').click();
  await expect(notes).toContainText("Friday");
  await openGroup(page);
  await send(page, `@ada when is it? [[scenario: recall ${event}]]`);
  await expect(log(page).getByText(`The ${event} is on Friday`).last()).toBeVisible({
    timeout: 60_000,
  });
});

test("each member answers from its own memory", async ({ page }) => {
  await openGroup(page);
  const said = (bot: string, text: string) =>
    log(page).locator(`section[data-speaker="${bot}"]`).filter({ hasText: text });
  await send(page, "What is your codeword? [[scenario: recall codeword]]");
  await expect(said(fixtures.ada, FACTS.ada)).toHaveCount(1, { timeout: 120_000 });
  await expect(said(fixtures.bora, FACTS.bora)).toHaveCount(1, { timeout: 120_000 });
  await expect(said(fixtures.main, "codeword")).toHaveCount(1, { timeout: 120_000 });
  await settled(page);
  await expect(said(fixtures.ada, FACTS.bora), "ada does not know bora's codeword").toHaveCount(0);
  await expect(said(fixtures.bora, FACTS.ada), "bora does not know ada's codeword").toHaveCount(0);
  await expect(said(fixtures.main, "Codeword:"), "the main Bot knows neither").toHaveCount(0);
});

test("with a lead, a message naming nobody goes to the lead, who hands it on", async ({ page }) => {
  await openGroup(page);
  await page.locator("#group-menu").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  const pinnedGroup = page.locator('#chat-list li[data-block=":pinned"] a[href*="/groups/"]');
  await sheet.locator("#group-pin").click();
  await expect(pinnedGroup).toHaveCount(1);
  await sheet.locator("#group-pin").click();
  await expect(pinnedGroup).toHaveCount(0);
  await sheet.locator('input[type="radio"][value="lead"]').check({ force: true });
  await choose(page, selectNamed(sheet, "lead"), fixtures.ada);
  const save = sheet.locator('button[type="submit"]').last();
  // The button is disabled while the lead is still being saved, too.
  const saved = page.waitForResponse((response) => response.url().includes("/rpc/groups/setup"));
  await save.click();
  expect((await saved).ok()).toBe(true);
  await expect(save).toBeDisabled({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  const taken = (bot: string) =>
    log(page).locator(`section[data-speaker="${bot}"]`).filter({ hasText: "I take it from here." });
  await send(page, "Who takes the invoices? [[scenario: assign bora]]");
  await expect(page.locator('[data-note="assigned"]').last()).toHaveAttribute(
    "data-bots",
    fixtures.bora,
    {
      timeout: 120_000,
    },
  );
  await expect(taken(fixtures.bora)).toHaveCount(1, { timeout: 120_000 });
  await settled(page);
  await expect(
    taken(fixtures.ada),
    "the lead hands the message on and does not answer it",
  ).toHaveCount(0);
  await expect(taken(fixtures.main), "only the Bot it went to answers").toHaveCount(0);
  await expect(log(page).getByText('{"assign"')).toHaveCount(0);
});

test("a member's step that needs the person's OK waits in the group and goes on once allowed", async ({
  page,
}, info) => {
  await openGroup(page);
  await send(page, "@ada clean up [[scenario: approval]]");
  const card = page.locator('section[data-ask="approval"]');
  const reply = log(page).locator(`section[data-speaker="${fixtures.ada}"]`).last();
  await expect(card.or(reply.getByText("Done with the clean-up."))).toBeVisible({
    timeout: 90_000,
  });
  if (await card.isVisible()) {
    await expect(page.locator("#group-title")).toContainText(/./);
    // For you lists it with the group's name and answers it, and the group goes on.
    await page.goto("/waiting");
    const waits = page.locator("#for-you li[data-waits][data-open] a", { hasText: NAME });
    await waits.first().click({ timeout: 60_000 });
    const asked = page.locator(`article[data-waiting="${fixtures.ada}"]`);
    await expect(asked.locator(`a[href="/groups/${groupId}"]`)).toBeVisible();
    await asked.locator('[data-choice="once"]').click();
    await expect(asked).toHaveCount(0);
    await openGroup(page);
    await expect(card).toHaveCount(0);
    await expect(reply).toContainText("Done with the clean-up.", { timeout: 90_000 });
  } else {
    unreached(info, "group-approval", "Hermes allowed the member's command without asking");
  }
  await settled(page);
});

test("one Bot is stopped while the round goes on, and a quiet one waits until it is named", async ({
  page,
}) => {
  await openGroup(page);
  const turn = (bot: string) => page.locator(`[data-turn="${bot}"]`);
  await send(page, "@ada @bora tidy up [[scenario: steps hold]]");
  // Hermes runs one member at a time, so whoever is first works and the other waits.
  const working = page.locator('[data-turn-state="working"]');
  await expect(working).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-turn-state="waiting"]')).toBeVisible({ timeout: 60_000 });
  const first = (await working.getAttribute("data-turn")) ?? "";
  const second = first === fixtures.ada ? fixtures.bora : fixtures.ada;
  await turn(first).click();
  await page.locator("#group-turn-stop").click();
  await expect(log(page).locator('[data-note="memberStopped"]')).toBeVisible({ timeout: 90_000 });
  await expect(turn(second)).toHaveAttribute("data-turn-state", "working", { timeout: 60_000 });
  await turn(second).click();
  await page.locator("#group-turn-stop").click();
  await settled(page);

  await page.locator("#group-menu").click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(`[data-quiet-toggle="${fixtures.bora}"]`).click();
  await expect(sheet.locator(`[data-quiet="${fixtures.bora}"]`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(log(page).locator('[data-note="quieted"]')).toBeVisible();
  await send(page, "@bora are you there?");
  await expect(log(page).locator('[data-note="unquieted"]')).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator("section[data-speaker]").last()).toHaveAttribute(
    "data-speaker",
    fixtures.bora,
    { timeout: 120_000 },
  );
  await settled(page);
});

test("Stop ends a running round, and the group's sheet renames it", async ({ page, capture }) => {
  await openGroup(page);
  await send(page, "@ada tidy again [[scenario: steps hold]]");
  const stop = page.locator("#group-stop");
  await expect(stop).toBeVisible({ timeout: 60_000 });
  await expect(
    log(page).locator(`section[data-speaker="${fixtures.ada}"] article[aria-busy="true"]`),
  ).toBeVisible({
    timeout: 60_000,
  });
  await stop.click();
  await settled(page);

  await page.locator("#group-title").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await sheet.getByRole("textbox").first().fill(RENAMED);
  await sheet.getByRole("textbox").first().press("Enter");
  await expect(page.locator("#group-title")).toContainText(RENAMED, { timeout: 30_000 });
  await capture("group-sheet", async (each) => {
    await openGroup(each);
    await each.locator("#group-menu").click();
    await expect(each.getByRole("dialog")).toBeVisible();
  });
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  await page.goto("/");
  const row = page.locator(`a[href="/groups/${groupId}"]`).first();
  await expect(row).toContainText(RENAMED, { timeout: 60_000 });
  await capture("roster-group", async (each) => {
    await each.goto("/");
    await expect(each.locator(`a[href="/groups/${groupId}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
  });
});

test("a routine posts its result into the group, and only the Bot it mentions answers", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const ref = { botId: fixtures.ada };
  const words = `Numbers ${tag}`;
  const made = (await rpc(
    stack,
    "routines/create",
    {
      ...ref,
      name: `Smoke numbers ${tag}`,
      when: { kind: "every", minutes: 10_000 },
      from: { kind: "own", instruction: `[[scenario: tools @bora ${words}]]` },
    },
    cookies,
    60_000,
  )) as { id: string };
  try {
    await page.goto(`/bots/${fixtures.ada}/routines/${made.id}`);
    await page.locator('[data-action="edit"]').click();
    const form = page.locator("dialog[open]");
    await choose(page, selectNamed(form, "routine-group"), groupId);
    await form.locator('button[type="submit"]').click();
    await expect(page.locator('[data-routine-group="in"]')).toContainText(RENAMED, {
      timeout: 60_000,
    });
    // Loading another page would take the request back before Hermes has it.
    const started = page.waitForResponse("**/rpc/routines/runNow");
    await page.locator('[data-action="run"]').click();
    expect((await started).ok()).toBe(true);

    await openGroup(page);
    const card = log(page).locator("article", { hasText: `Smoke numbers ${tag}` });
    // The server looks for finished runs once a minute.
    await expect(card).toContainText(words, { timeout: 180_000 });
    const answers = (bot: string) =>
      card.locator(`xpath=following::section[@data-speaker="${bot}"]`);
    await expect(answers(fixtures.bora)).toHaveCount(1, { timeout: 120_000 });
    await settled(page);
    await expect(answers(fixtures.ada)).toHaveCount(0);
    await expect(answers(fixtures.main)).toHaveCount(0);
  } finally {
    await rpc(stack, "routines/remove", { ...ref, routineId: made.id }, cookies);
  }
});

test("deleting the group asks once, and the group is gone", async ({ page, capture }, info) => {
  await openGroup(page);
  await page.locator("#group-menu").click();
  await page.locator("#group-delete").click();
  // The question comes into view at the sheet's end, and Escape puts away the question alone.
  await expect(page.locator("#group-delete-confirm")).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(page.locator("#group-delete-confirm")).toHaveCount(0);
  await expect(page.locator("#group-delete")).toBeFocused();
  await page.locator("#group-delete").click();
  await page.locator("#group-delete-confirm").click();
  await expect(page).toHaveURL(/\/$/, { timeout: 60_000 });
  await expect(page.locator(`a[href="/groups/${groupId}"]`)).toHaveCount(0, { timeout: 60_000 });
  await capture("group-gone", async (each) => {
    await each.goto(`/groups/${groupId}`);
    await expect(each.locator("#group-gone")).toBeVisible({ timeout: 60_000 });
  });

  unreached(info, "group-loading", "the skeleton shows only until the first page arrives");
  unreached(info, "group-cant-open", "needs Hermes to refuse the log read of a group that exists");
  unreached(info, "group-retry", "needs a member turn Hermes leaves unsettled (a gateway crash)");
  unreached(info, "groups-unavailable", "needs a Hermes whose group driver is not running");
  unreached(info, "new-group-too-few-bots", "the development Hermes always has three Bots");
});
