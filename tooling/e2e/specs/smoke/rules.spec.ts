import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// Working rules (ADR-030) on the development Hermes with the fake model: the owner writes a rule of
// their own on the page, and a Bot's turn holds it; somebody else writes one for everyone, which the
// owner's turns leave out until the owner has read it in the decisions and kept it. A Bot's own rule,
// written on its page, reaches its routine, whose proposal the owner accepts. Elements are
// found by id, name, value and data attributes, never by translated text.

test.describe.configure({ timeout: 420_000 });

const tag = randomBytes(3).toString("hex");
const OWN = `Quotes ${tag} leave out the tax`;
const SHARED = `Letters ${tag} end with a phone number`;

const log = (page: Page) => page.getByRole("log");
const form = (page: Page) => page.locator("#rule-form");
const row = (page: Page, title: string) =>
  page.locator('main button[id^="rule-"]', { hasText: title });

async function openRules(page: Page): Promise<void> {
  await page.goto("/company/rules");
  await expect(page.locator('[data-action="add-rule"]')).toBeVisible({ timeout: 60_000 });
}

/** Asks the Bot in its main chat for the line of its notes that holds `word`. */
async function recall(page: Page, botId: string, word: string, answer: RegExp): Promise<void> {
  await page.goto(`/bots/${botId}`);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(`What holds here? [[scenario: recall ${word}]]`);
  await composer.press("Enter");
  await expect(log(page).getByText(answer).last()).toBeVisible({ timeout: 120_000 });
  await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
}

test("a Bot's own rule reaches its routine, which proposes one the owner accepts", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const bot = await createBot(
    stack,
    { profileName: `own-${tag}`, name: `Own ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  /** Runs a routine with this instruction once and returns what the Bot wrote. */
  const runOnce = async (name: string, instruction: string): Promise<string> => {
    const { id } = (await rpc(
      stack,
      "routines/create",
      {
        botId: bot,
        name,
        when: { kind: "time", hour: 3, minute: 15, days: [1] },
        timezone: "Europe/Istanbul",
        from: { kind: "own", instruction },
      },
      cookies,
      60_000,
    )) as { id: string };
    await rpc(stack, "routines/runNow", { botId: bot, routineId: id }, cookies, 60_000);
    let output: string | null = null;
    await expect
      .poll(
        async () => {
          const runs = (await rpc(
            stack,
            "routines/recentRuns",
            { botId: bot },
            cookies,
            60_000,
          )) as { routineId: string; output: string | null }[];
          output = runs.find(({ routineId }) => routineId === id)?.output ?? null;
          return output !== null;
        },
        { timeout: 120_000 },
      )
      .toBe(true);
    return output ?? "";
  };
  const lesson = {
    title: `Dates ${tag}`,
    text: `Dates ${tag} are written in full`,
    reason: "A customer misread one",
    scope: "person",
  };
  try {
    await page.goto(`/bots/${bot}/about`);
    await page.locator("#bot-rules").click();
    await page.locator('[data-action="add-rule"]').click();
    await form(page).locator('[name="rule-title"]').fill(`Totals ${tag}`);
    await form(page).locator('[name="rule-text"]').fill(`Totals ${tag} are added twice`);
    await form(page).locator('[data-action="save-rule"]').click();
    await expect(form(page)).toHaveCount(0, { timeout: 30_000 });
    await expect(row(page, `Totals ${tag}`)).toBeVisible();
    await capture("bot-rules", async (each) => {
      await each.goto(`/bots/${bot}/rules`);
      await expect(row(each, `Totals ${tag}`)).toBeVisible({ timeout: 60_000 });
    });
    expect(await runOnce("Check", `Go [[scenario: recall totals ${tag}]]`)).toContain(
      "are added twice",
    );

    const propose = (name: string, input: object) =>
      runOnce(
        name,
        `Go [[scenario: call run_novogent_action|${JSON.stringify({ action: "rules.propose", input })}]]`,
      );
    // A lesson for its own work holds at once; one for the person waits for them.
    const own = {
      title: `Sources ${tag}`,
      text: `Sources ${tag} are named`,
      reason: "A figure had none",
    };
    await propose("Learn", own);
    await page.goto(`/bots/${bot}/rules`);
    await expect(row(page, own.title)).toBeVisible({ timeout: 60_000 });

    await propose("Suggest", lesson);
    await page.goto("/company/decisions");
    await page
      .locator("main a", { hasText: `Dates ${tag}` })
      .first()
      .click();
    const proposal = page.locator('main [data-rule-change="proposed"]');
    await expect(proposal).toContainText(lesson.text, { timeout: 30_000 });
    const proposalUrl = page.url();
    await capture("rule-proposal", async (each) => {
      await each.goto(proposalUrl);
      await expect(each.locator('main [data-rule-change="proposed"]')).toBeVisible({
        timeout: 60_000,
      });
    });
    await page.locator("main #option-accept").click();
    await expect(page.locator("main #decision-outcome")).toBeVisible({ timeout: 30_000 });
    await recall(page, bot, `dates ${tag}`, new RegExp(lesson.text));
  } finally {
    const { rules } = (await rpc(stack, "rules/list", {}, cookies)) as {
      rules: { id: string; title: string; updatedAt: number }[];
    };
    for (const { id, title, updatedAt } of rules)
      if (title === lesson.title)
        await rpc(stack, "rules/remove", { id, updatedAt }, cookies).catch(() => undefined);
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});

test("a rule reaches a Bot's turn, and somebody else's for everyone waits for the owner's eyes", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const bot = await createBot(
    stack,
    { profileName: `rules-${tag}`, name: `Rules ${tag}`, hue: 120, role: "", soul: "" },
    cookies,
  );
  try {
    await openRules(page);
    await expect(page.locator("#rules-empty")).toBeVisible();
    await capture("rules-empty", async (each) => {
      await openRules(each);
      await expect(each.locator("#rules-empty")).toBeVisible();
    });

    // The owner's own rule, written on the page, is in the next turn of their Bot.
    await page.locator('[data-action="add-rule"]').click();
    await expect(form(page)).toBeVisible();
    await expect(form(page).locator('[data-action="save-rule"]')).toBeDisabled();
    await form(page).locator('[name="rule-title"]').fill(`Quotes ${tag}`);
    await form(page).locator('[name="rule-text"]').fill(OWN);
    await form(page).locator('[data-action="save-rule"]').click();
    await expect(form(page)).toHaveCount(0, { timeout: 30_000 });
    await expect(row(page, `Quotes ${tag}`)).toBeVisible();
    await recall(page, bot, `quotes ${tag}`, new RegExp(OWN));

    // A person with no Bot of their own writes one for everyone: it holds, and the owner is asked.
    const name = `Smoke rules ${tag}`;
    const token = await createInvitationToken(stack, cookies, name, []);
    const member = await signUp(stack, newCredentials(name), token);
    const saved = (await rpc(
      stack,
      "rules/save",
      { scope: "company", title: `Letters ${tag}`, text: SHARED, reason: "Customers call back" },
      member,
    )) as { id: string; told: string };
    expect(saved.told).toBe("owner");
    const theirs = (await rpc(stack, "rules/list", undefined, member)) as {
      rules: { title: string }[];
    };
    expect(theirs.rules.map(({ title }) => title)).toEqual([`Letters ${tag}`]);
    await recall(
      page,
      bot,
      `letters ${tag}`,
      new RegExp(`Nothing I was given mentions letters ${tag}`),
    );
    await expect(log(page).getByText(SHARED)).toHaveCount(0);

    await openRules(page);
    await row(page, `Letters ${tag}`).click();
    await expect(form(page).locator("#rule-waiting a")).toBeVisible({ timeout: 30_000 });
    const decisionUrl = await form(page).locator("#rule-waiting a").getAttribute("href");
    await capture("rule-open", async (each) => {
      await openRules(each);
      await row(each, `Letters ${tag}`).click();
      await expect(form(each).locator("#rule-waiting a")).toBeVisible({ timeout: 30_000 });
    });
    await form(page).locator("#rule-waiting a").click();
    const change = page.locator('main [data-rule-change="added"]');
    await expect(change.locator('[data-side="after"]')).toContainText(SHARED, { timeout: 30_000 });
    await capture("rule-decision", async (each) => {
      await each.goto(decisionUrl ?? "");
      await expect(each.locator('main [data-rule-change="added"]')).toBeVisible({
        timeout: 60_000,
      });
    });
    await page.locator("main #option-keep").click();
    await expect(page.locator("main #decision-outcome")).toBeVisible({ timeout: 30_000 });
    await recall(page, bot, `letters ${tag}`, new RegExp(SHARED));

    // A change of it is one Undo away in the decision, which puts the text the owner saw back.
    const list = (await rpc(stack, "rules/list", undefined, member)) as {
      rules: { id: string; updatedAt: number }[];
    };
    const kept = list.rules.find(({ id }) => id === saved.id);
    await rpc(
      stack,
      "rules/save",
      {
        id: saved.id,
        updatedAt: kept?.updatedAt,
        scope: "company",
        title: `Letters ${tag}`,
        text: "Changed",
      },
      member,
    );
    await openRules(page);
    await row(page, `Letters ${tag}`).click();
    await form(page).locator("#rule-waiting a").click();
    await expect(page.locator('main [data-rule-change="changed"]')).toBeVisible({
      timeout: 30_000,
    });
    await page.locator("main #option-undo").click();
    await expect(page.locator("main #decision-outcome")).toBeVisible({ timeout: 30_000 });
    await openRules(page);
    await expect(row(page, `Letters ${tag}`)).toContainText(SHARED);

    // Taking a rule away offers its return in the toast.
    await openRules(page);
    await row(page, `Quotes ${tag}`).click();
    await form(page).locator('[data-action="remove-rule"]').click();
    await expect(row(page, `Quotes ${tag}`)).toHaveCount(0, { timeout: 30_000 });
    await page.locator("[data-sonner-toast] [data-button]").first().click();
    await expect(row(page, `Quotes ${tag}`)).toBeVisible({ timeout: 30_000 });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});
