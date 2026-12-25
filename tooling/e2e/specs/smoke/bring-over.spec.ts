import { randomBytes } from "node:crypto";

import { rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// What another assistant knows about a person, brought over on its page: the pasted answer becomes
// lines, a planted key is left out and named, repeating work starts without its tick, the ticked
// lines are kept as the person's own, and one undo takes them back. The company's memory is off
// here, so facts go to a guide of the person's. Elements are found by data attributes, never by
// translated text.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const KEY = `sk-${randomBytes(12).toString("hex")}`;
const ANSWER = `Of course! Here it is.

\`\`\`
# About me
- Runs the print shop ${tag}
- The shop's key is ${KEY}
# How I want work done
- Short answers first ${tag}
# Repeating work
- Stock check | every Monday at 08:30 | Count the paper
\`\`\`
`;

test("an answer is pasted, reviewed, kept and taken back", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const rules = async () =>
    (
      (await rpc(stack, "rules/list", undefined, cookies)) as {
        rules: { scope: string; title: string }[];
      }
    ).rules.filter(({ scope }) => scope === "person").length;
  const before = await rules();

  await page.goto("/settings/memory");
  await page.locator("#bring-over").click({ timeout: 60_000 });
  const box = page.locator('textarea[name="answer"]');
  await box.fill(ANSWER, { timeout: 60_000 });
  await page.locator('[data-action="read-answer"]').click();

  const lines = page.locator("[data-brought]");
  await expect(lines).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator('[data-bring-over="withheld"]')).toBeVisible();
  await expect(page.locator("main")).not.toContainText(KEY);
  await expect(page.locator('[data-brought="fact"] input[type="checkbox"]')).toBeChecked();
  await expect(page.locator('[data-brought="routine"] input[type="checkbox"]')).not.toBeChecked();
  expect(await rules(), "nothing is kept before the press").toBe(before);
  await capture("bring-over-review", async (each) => {
    await each.goto("/bring-over");
    await each.locator('textarea[name="answer"]').fill(ANSWER, { timeout: 60_000 });
    await each.locator('[data-action="read-answer"]').click();
    await expect(each.locator("[data-brought]")).toHaveCount(3, { timeout: 30_000 });
  });

  await page.goto("/bring-over");
  await box.fill(ANSWER, { timeout: 60_000 });
  await page.locator('[data-action="read-answer"]').click();
  await page.locator('[data-action="bring-over-keep"]').click({ timeout: 30_000 });
  await expect(page.locator('[data-bring-over="last"]')).toBeVisible({ timeout: 60_000 });
  await expect.poll(rules).toBe(before + 2);

  await page.reload();
  await page.locator('[data-action="bring-over-undo"]').click({ timeout: 60_000 });
  await expect(page.locator('[data-bring-over="last"]')).toHaveCount(0, { timeout: 60_000 });
  expect(await rules()).toBe(before);
});

test("an answer without headings is offered to a Bot, and stays readable", async ({ page }) => {
  await page.goto("/bring-over");
  await page
    .locator('textarea[name="answer"]')
    .fill(`You run the print shop ${tag}.`, { timeout: 60_000 });
  await page.locator('[data-action="read-answer"]').click();
  await expect(page.locator('[data-bring-over="rest"]')).toContainText(tag, { timeout: 30_000 });
  await expect(page.locator('[data-action="let-bot-sort"]')).toBeVisible();
  await page.locator('[data-action="bring-over-back"]').click();
  await expect(page.locator('textarea[name="answer"]')).toHaveValue(new RegExp(tag));
});
