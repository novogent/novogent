import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

import { createBot, rpc, type StateCookie } from "../../src/account.ts";
import { devHermesHome } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// A card a Bot raises with Novogent's plugin tool raise_card, handled on the Company Hub: rated
// helpful, which reaches the Bot's prompt file, postponed and brought back with Undo, marked done and
// brought back, then answered with the reply it offers, which opens a topic with the Bot. The run's own Bot raises it through the fake model's card scenario.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const ACT = { timeout: 30_000 };
const word = randomBytes(3).toString("hex");
const profileName = `keeper-${word}`;
let testBotId: string;
const TITLE = `File the VAT return ${word}`;
const REPLY = `Write the draft ${word}`;
const card = (page: Page) => page.locator("#hub-cards li[data-card]").filter({ hasText: TITLE });

/** The id of this run's card once the Bot raised it; null while it is not showing. */
async function raised(stack: StackUrls, cookies: readonly StateCookie[]): Promise<string | null> {
  const list = await rpc(stack, "cards/list", undefined, cookies);
  const cards =
    typeof list === "object" && list !== null && "cards" in list && Array.isArray(list.cards)
      ? (list.cards as unknown[])
      : [];
  for (const each of cards)
    if (
      typeof each === "object" &&
      each !== null &&
      "title" in each &&
      each.title === TITLE &&
      "id" in each &&
      typeof each.id === "string"
    )
      return each.id;
  return null;
}

const botSection = () => {
  try {
    const sections: unknown = JSON.parse(
      readFileSync(join(devHermesHome, "novogent", "card-ratings.json"), "utf8"),
    );
    if (typeof sections !== "object" || sections === null) return "";
    const entry = Object.entries(sections).find(([bot]) => bot === testBotId);
    return entry ? String(entry[1]) : "";
  } catch {
    return "";
  }
};

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Keeper ${word}`, hue: 140, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
});

test("a Bot's card is rated, postponed and brought back, marked done, then answered from the Hub", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  await rpc(
    stack,
    "bots/send",
    {
      botId: testBotId,
      text: `[[scenario: card deadline|${TITLE}|2026-12-31T17:00:00+03:00|${REPLY}]]`,
    },
    cookies,
  );
  let id: string | null = null;
  await expect
    .poll(async () => (id = await raised(stack, cookies)), { timeout: 120_000 })
    .not.toBeNull();

  try {
    await page.goto("/company");
    await expect(card(page)).toBeVisible({ timeout: 60_000 });
    await expect(card(page)).toHaveAttribute("data-kind", "deadline");
    await expect(card(page).locator("[data-due]")).toBeVisible();
    // Why it was raised and where it comes from fold under the title.
    const why = card(page).locator("[data-card-why]");
    await why.locator("button[aria-expanded]").click(ACT);
    await expect(why.locator('a[href="https://example.com/vat"]')).toBeVisible();
    await capture("hub-card", async (each) => {
      await each.goto("/company");
      await expect(card(each)).toBeVisible({ timeout: 60_000 });
    });

    // Helpful reaches the Bot: its prompt file counts the card by its kind, never by the title from
    // the person's own conversation.
    const helpful = card(page).locator('button[name="helpful"]');
    await helpful.click(ACT);
    await expect(helpful).toHaveAttribute("aria-pressed", "true", ACT);
    await expect
      .poll(botSection, { timeout: 30_000 })
      .toContain('Helpful: "a private deadline card"');
    expect(botSection()).not.toContain(TITLE);

    // Not helpful saves at once and then asks why; the reason reaches the Bot too.
    await card(page).locator('button[name="not_helpful"]').click(ACT);
    const reason = card(page).locator('[data-card-reason] button[data-reason="small"]');
    await reason.click(ACT);
    await expect(reason).toHaveAttribute("aria-pressed", "true", ACT);
    await expect.poll(botSection, { timeout: 30_000 }).toContain("(too small)");

    // Later hides it until its time; Undo brings it back now.
    await card(page).locator('[data-action="postpone"]').click();
    await page.locator('[role="menuitem"][data-choice="tomorrow"]').click();
    await expect(card(page)).toHaveCount(0, ACT);
    const away = page.locator("#hub-cards [data-put-off]");
    await away.locator("button[aria-expanded]").click(ACT);
    await expect(away.locator("[data-put-off-item]").filter({ hasText: TITLE })).toBeVisible();
    await page.locator("[data-sonner-toast] button[data-action]").last().click(ACT);
    await expect(card(page)).toBeVisible(ACT);
    await expect(away).toHaveCount(0, ACT);

    // Done takes it off the Hub, by keyboard.
    await card(page).locator('button[name="card-done"]').focus();
    await page.keyboard.press("Enter");
    await expect(card(page)).toHaveCount(0, ACT);
    expect(await raised(stack, cookies)).toBeNull();
    await page.locator("[data-sonner-toast] button[data-action]").last().click(ACT);
    await expect(card(page)).toBeVisible(ACT);

    // A reply opens a topic that starts with it and the card, and the card is gone.
    await card(page).locator("button[data-reply]").filter({ hasText: REPLY }).click(ACT);
    await expect(page).toHaveURL(new RegExp(`/bots/${testBotId}\\?topic=`), { timeout: 60_000 });
    const asked = page.locator("main").getByText(REPLY).first();
    await expect(asked).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => raised(stack, cookies), ACT).toBeNull();
  } finally {
    // The rating leaves the Bot's prompt file again; the card was this run's only one.
    if (id) {
      await rpc(stack, "cards/restore", { id }, cookies).catch(() => undefined);
      await rpc(stack, "cards/rate", { id, rating: null }, cookies).catch(() => undefined);
      await rpc(stack, "cards/done", { id }, cookies).catch(() => undefined);
    }
  }
});
