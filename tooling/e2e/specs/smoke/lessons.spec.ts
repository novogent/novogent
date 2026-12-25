import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// A Bot learns from a file handed over on its Abilities page: the message opens a topic, the Bot
// (the fake model, told by the message what to do) keeps a skill and a rule, and the card shows both
// with their sentence. The rule holds once it is ticked, the skill's page names its file, and an
// undo takes each back. Elements are found by id, name and data attributes, never by translated text.

test.describe.configure({ timeout: 420_000 });

const tag = randomBytes(3).toString("hex");
const SENTENCE = "Always ask for the order number first.";
const SKILL = `returns-${tag}`;
const RULE = `Returns ${tag}`;

const lastReply = (page: Page) => page.getByRole("log").locator("article").last();

async function act(page: Page, action: string, input: object, answer: RegExp): Promise<void> {
  const composer = page.locator("#composer");
  await composer.fill(`Go on [[scenario: action ${action}|${JSON.stringify(input)}]]`);
  await composer.press("Enter");
  await expect(lastReply(page)).toContainText(answer, { timeout: 120_000 });
  await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
}

test("a file becomes a skill and a rule to tick, each with its source and an undo", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `pupil-${tag}`, name: `Pupil ${tag}`, hue: 150, role: "", soul: "" },
    cookies,
  );
  const holds = async () =>
    (
      (await rpc(stack, "rules/list", undefined, cookies)) as { rules: { title: string }[] }
    ).rules.some(({ title }) => title === RULE);
  try {
    await page.goto(`/bots/${botId}/abilities`);
    await page.locator("#skill-teach").click({ timeout: 60_000 });
    await page.locator("[data-lesson-files]").setInputFiles({
      name: `returns-${tag}.md`,
      mimeType: "text/markdown",
      buffer: Buffer.from(`# Returns\n\n${SENTENCE}\n`),
    });
    await expect(page.locator(`[data-lesson-file="returns-${tag}.md"]`)).toBeVisible();
    await page.locator('input[name="lesson-note"]').fill("[[scenario: action lessons.open]]");
    await page.locator('[data-action="teach"]').click();
    await expect(page).toHaveURL(new RegExp(`/bots/${botId}\\?topic=`), { timeout: 60_000 });
    await expect(lastReply(page)).toContainText(/lesson-[0-9a-f]{16}/, { timeout: 120_000 });
    const lesson = /lesson-[0-9a-f]{16}/.exec(await lastReply(page).innerText())?.[0];
    if (!lesson) throw new Error("The Bot found no lesson.");
    await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });

    const from = { source: 0, place: "Returns", quote: SENTENCE };
    const items = [
      {
        kind: "skill",
        name: SKILL,
        description: "How a return is handled. Use it when a customer sends something back.",
        body: "1. Ask for the order number.\n2. Look the order up.",
        ...from,
      },
      { kind: "rule", title: RULE, text: "Ask for the order number first.", ...from },
    ];
    await act(page, "lessons.keep", { lesson, items }, /kept\D+2/);
    await act(page, "lessons.finish", { lesson }, /shown/);

    const card = page.locator(`[data-lesson="${lesson}"]`);
    const skill = card.locator('[data-learned="skill"]');
    const rule = card.locator('[data-learned="rule"]');
    await expect(skill).toHaveAttribute("data-state", "saved", { timeout: 60_000 });
    await expect(skill).toContainText(SENTENCE);
    await expect(rule).toHaveAttribute("data-state", "waits");
    expect(await holds(), "a rule nobody ticked holds for nobody").toBe(false);
    const chat = page.url();
    await capture("lesson-card", async (each) => {
      await each.goto(chat);
      await expect(each.locator(`[data-lesson="${lesson}"] [data-learned]`)).toHaveCount(2, {
        timeout: 60_000,
      });
    });

    await rule.locator("label").click();
    await card.locator('[data-action="accept-rules"]').click();
    await expect(rule).toHaveAttribute("data-state", "saved", { timeout: 60_000 });
    expect(await holds()).toBe(true);

    await page.goto(`/bots/${botId}/abilities?skill=${SKILL}`);
    const source = page.locator('[data-taught="same"]');
    await expect(source).toContainText(`returns-${tag}.md`, { timeout: 60_000 });
    await expect(source.locator('[data-action="read-again"]')).toBeVisible();

    await page.goto(chat);
    await rule.locator('[data-action="lesson-undo"]').click({ timeout: 60_000 });
    await expect(rule).toHaveAttribute("data-state", "waits", { timeout: 60_000 });
    expect(await holds()).toBe(false);
    await skill.locator('[data-action="lesson-undo"]').click();
    await expect(skill).toHaveAttribute("data-state", "undone", { timeout: 60_000 });
    await page.goto(`/bots/${botId}/abilities`);
    await expect(page.locator("#skill-teach")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator(`a[href*='?skill=${SKILL}']`)).toHaveCount(0);
  } finally {
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

test("an empty lesson is not sent, and only a recording offers to be kept", async ({
  page,
  capture,
}) => {
  const open = async (each: Page) => {
    await each.goto("/company/rules");
    await each.locator("#rules-teach").click({ timeout: 60_000 });
    await expect(each.locator("#teach-form")).toBeVisible();
  };
  await open(page);
  await page.locator('[data-action="teach"]').click();
  await expect(page.locator('#teach-form [role="alert"]')).toBeVisible();
  await expect(page).toHaveURL(/\/company\/rules$/);
  await expect(page.locator("#lesson-keep-recording")).toHaveCount(0);
  await page.locator("[data-lesson-files]").setInputFiles({
    name: "job.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("frames"),
  });
  await expect(page.locator("#lesson-keep-recording")).toHaveAttribute("aria-checked", "false");
  await capture("teach-sheet", open);
});
