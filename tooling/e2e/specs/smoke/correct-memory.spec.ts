import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// Correcting what a Bot knows from the screen (the Memory and learning module), with a Bot this
// spec makes on the development Hermes and the fake model's recall scenario, which quotes the line
// of its instructions that holds a word. The Bot answers from a memory entry first, so its Bot Chat
// holds instructions with the old entry; the entry is corrected on the memory page, and the same
// Bot Chat's next answer quotes the corrected text. A skill switched off on the abilities page
// leaves the next answer's instructions, and comes back when it is switched on.

test.describe.configure({ mode: "serial", timeout: 600_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `scribe-${tag}`;
let testBotId: string;
const NAME = `Scribe ${tag}`;
const profile = join(devHermesHome, "profiles", profileName);
// Words no other line of the Bot's instructions holds, so the recall quotes only these.
const PROJECT = `kestrel${tag}`;
const SKILL = `minutes-keeper-${tag}`;
const OLD = `The planning call for ${PROJECT} is on Tuesdays.`;
const NEW = `The planning call for ${PROJECT} moved to Thursdays at 14:00.`;
const OTHER = "Invoices go out on the first working day of the month.";
const SKILL_FILE = `---
name: ${SKILL}
description: Keeps the minutes of the planning call, one line per decision.
version: 1.0.0
license: MIT
---

# Minutes

1. Note who joined.
2. Write each decision on one line.
`;

const composer = (page: Page) => page.locator("#composer");
const replies = (page: Page) => page.getByRole("log").locator("article");
const entries = (page: Page) => page.locator("[data-memory-entry]");
const editor = (page: Page) => page.locator('textarea[id^="memory-"]');
const skillSwitch = (page: Page) =>
  page.locator("li", { has: page.locator(`a[href*='?skill=${SKILL}']`) }).getByRole("switch");

/** Asks the Bot what its instructions say about `word`, once the turn before has ended. */
async function ask(page: Page, word: string): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("log")).not.toHaveAttribute("aria-busy", "true", {
    timeout: 60_000,
  });
  await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
    timeout: 60_000,
  });
  await composer(page).fill(`What do you know about ${word}? [[scenario: recall ${word}]]`);
  await composer(page).press("Enter");
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: NAME, hue: 140, role: "", soul: "" },
    cookies,
  );
  // What the Bot already knows before its first turn, as Hermes keeps it in the profile.
  mkdirSync(join(profile, "memories"), { recursive: true });
  writeFileSync(join(profile, "memories", "MEMORY.md"), [OLD, OTHER].join("\n§\n"));
  mkdirSync(join(profile, "skills", "notes", SKILL), { recursive: true });
  writeFileSync(join(profile, "skills", "notes", SKILL, "SKILL.md"), SKILL_FILE);
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
});

test("an entry corrected on the memory page is what the Bot answers with on its next turn, and a skill switched off leaves it", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  await ask(page, PROJECT);
  await expect(
    replies(page).filter({ hasText: `I remember: ${OLD}` }),
    "the first turn answers from the entry as it was",
  ).toBeVisible({ timeout: 120_000 });

  // Correct it on the memory page from the keyboard: Enter opens the entry, Enter saves it.
  await page.goto(`/bots/${testBotId}/memory`);
  await expect(entries(page)).toHaveCount(2, { timeout: 60_000 });
  const entry = entries(page).filter({ hasText: PROJECT });
  // The page shows its parts together, and a part takes no focus before that.
  await expect(entry).toBeVisible();
  await entry.focus();
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeFocused();
  await editor(page).fill(NEW);
  await page.keyboard.press("Enter");
  await expect(editor(page)).toHaveCount(0);
  await expect(entries(page).filter({ hasText: "Thursdays at 14:00" })).toBeVisible();
  expect(readFileSync(join(profile, "memories", "MEMORY.md"), "utf8")).toContain(NEW);

  await ask(page, PROJECT);
  await expect(
    replies(page).filter({ hasText: `I remember: ${NEW}` }),
    "the next turn in the same Bot Chat answers from the corrected entry",
  ).toBeVisible({ timeout: 120_000 });
  await expect(replies(page).filter({ hasText: `I remember: ${OLD}` })).toHaveCount(1);
  const { cookies } = await owner.session();
  const history = JSON.stringify(await rpc(stack, "bots/history", { botId: testBotId }, cookies));
  expect(history, "both answers are in the one Bot Chat").toContain(OLD);
  expect(history).toContain(NEW);
  await capture("memory-corrected-answer", async (each) => {
    await each.goto(`/bots/${testBotId}`);
    await expect(replies(each).filter({ hasText: `I remember: ${NEW}` })).toBeVisible({
      timeout: 60_000,
    });
  });

  // The skill is in the Bot's instructions, leaves them when switched off, and comes back.
  await ask(page, SKILL);
  await expect(replies(page).filter({ hasText: `I remember:` }).last()).toContainText(SKILL, {
    timeout: 120_000,
  });
  await page.goto(`/bots/${testBotId}/abilities`);
  await expect(skillSwitch(page)).toHaveAttribute("aria-checked", "true", { timeout: 60_000 });
  await skillSwitch(page).focus();
  await page.keyboard.press("Space");
  await expect(skillSwitch(page)).toHaveAttribute("aria-checked", "false");
  await expect(skillSwitch(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });

  await ask(page, SKILL);
  await expect(
    replies(page).filter({ hasText: `Nothing I was given mentions ${SKILL}` }),
    "the next turn no longer has the skill switched off",
  ).toBeVisible({ timeout: 120_000 });

  await page.goto(`/bots/${testBotId}/abilities`);
  await skillSwitch(page).click();
  await expect(skillSwitch(page)).toHaveAttribute("aria-checked", "true");
  await expect(skillSwitch(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
  await ask(page, SKILL);
  await expect(replies(page).filter({ hasText: `I remember:` })).toHaveCount(4, {
    timeout: 120_000,
  });
  await expect(replies(page).filter({ hasText: `I remember:` }).last()).toContainText(SKILL);
});

test("a tool family switched off on the abilities page is gone from the Bot's next turn, and back once on", async ({
  page,
}) => {
  const toolSwitch = page.locator("li[data-tool='terminal'] [role='switch']");
  const said = (text: string) => replies(page).filter({ hasText: text });
  const askTool = async () => {
    await page.goto(`/bots/${testBotId}`);
    await expect(composer(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
      timeout: 60_000,
    });
    await composer(page).fill("Can you run commands? [[scenario: tools terminal]]");
    await composer(page).press("Enter");
  };
  await askTool();
  await expect(said("I have the tool terminal.")).toHaveCount(1, { timeout: 120_000 });

  await page.goto(`/bots/${testBotId}/abilities`);
  await expect(toolSwitch).toHaveAttribute("aria-checked", "true", { timeout: 60_000 });
  await toolSwitch.click();
  await expect(toolSwitch).toHaveAttribute("aria-checked", "false");
  await expect(toolSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
  await askTool();
  await expect(
    said("I do not have the tool terminal."),
    "the next turn has no terminal",
  ).toHaveCount(1, { timeout: 120_000 });

  await page.goto(`/bots/${testBotId}/abilities`);
  await toolSwitch.click();
  await expect(toolSwitch).toHaveAttribute("aria-checked", "true");
  await expect(toolSwitch).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
  await askTool();
  await expect(said("I have the tool terminal."), "and has it again once on").toHaveCount(2, {
    timeout: 120_000,
  });
});

test("with Ask before remembering on, what the Bot wants to keep waits on the memory page until it is saved", async ({
  page,
  stack,
  owner,
}) => {
  const note = `The ${PROJECT} budget is forty thousand.`;
  const asking = page.locator('[role="switch"][aria-describedby="learning-askMemory-hint"]');
  const { cookies } = await owner.session();
  const setAsking = async (askMemory: boolean) => {
    await asking.click();
    await expect(asking).toHaveAttribute("aria-checked", String(askMemory));
    // The switch reflects the choice before Hermes has saved it.
    await expect(asking).not.toHaveAttribute("aria-busy", "true");
    const saved = await rpc(stack, "memory/learning", { botId: testBotId }, cookies);
    expect(saved).toMatchObject({ settings: { askMemory } });
  };
  await page.goto(`/bots/${testBotId}/memory`);
  await expect(asking).toHaveAttribute("aria-checked", "false", { timeout: 60_000 });
  await setAsking(true);

  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
    timeout: 60_000,
  });
  await composer(page).fill(`Keep this [[scenario: remember ${note}]]`);
  await composer(page).press("Enter");
  await expect(replies(page).filter({ hasText: "Memory:" }).last()).toBeVisible({
    timeout: 120_000,
  });

  await page.goto(`/bots/${testBotId}/memory`);
  const waiting = page.locator("[data-pending-write]").filter({ hasText: note });
  await expect(waiting, "the write waits for an answer").toBeVisible({ timeout: 60_000 });
  expect(readFileSync(join(profile, "memories", "MEMORY.md"), "utf8")).not.toContain(note);
  await waiting.locator('[data-answer="save"]').click();
  await expect(waiting).toHaveCount(0, { timeout: 30_000 });
  await expect(entries(page).filter({ hasText: note }), "saved, it is a memory").toBeVisible({
    timeout: 30_000,
  });
  expect(readFileSync(join(profile, "memories", "MEMORY.md"), "utf8")).toContain(note);

  await setAsking(false);
});
