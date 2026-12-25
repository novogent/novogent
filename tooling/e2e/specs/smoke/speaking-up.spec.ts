import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, policyNow, restorePolicy, rpc, type StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// How plainly Bots speak, and the history of a Bot's instructions, on the development Hermes: the
// owner chooses when Bots give their view on the policy page, and a change to a Bot's instructions
// shows in the change log, where the owner puts the earlier text back. The policy is restored and
// the Bot this spec makes is removed before it ends. Elements are found by id, name and value.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `candid-${tag}`;
let testBotId: string;
const FIRST = `# Candid ${tag}\n\nYou are Candid. You help with: the books.\n`;
const SECOND = `${FIRST}\nCheck every total twice before you report it.\n`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

async function soulNow(stack: StackUrls, cookies: readonly StateCookie[]): Promise<unknown> {
  const details = await rpc(stack, "botAdmin/get", { botId: testBotId }, cookies);
  return isRecord(details) ? details.soul : undefined;
}

const form = (page: Page) => page.locator("form#policy");
const advice = (page: Page) => form(page).locator('[data-section="advice"]');
const level = (page: Page, value: string) =>
  advice(page).locator(`label:has(input[type="radio"][value="${value}"])`);

/** The policy page at its first part, who decides. */
async function openLevels(page: Page): Promise<void> {
  await page.goto("/company/policy");
  await expect(form(page).locator('[data-level="act"]')).toBeVisible({ timeout: 60_000 });
}

async function openPolicy(page: Page): Promise<void> {
  await openLevels(page);
  // The wide page shows one part of the policy at a time; a phone shows every part at once.
  const work = form(page).locator('[data-group="work"]');
  if (await work.isVisible()) await work.click();
  await expect(advice(page)).toBeVisible();
}

test("the owner chooses when Bots give their view, and the choice is saved", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const { policy: initial } = await policyNow(stack, cookies);
  try {
    await openPolicy(page);
    await capture("policy-advice", openPolicy);
    const save = page.locator('button[type="submit"][form="policy"]');
    await expect(advice(page).locator(`input[value="${String(initial.advice)}"]`)).toBeChecked();
    await level(page, "asked").click();
    await expect(advice(page).locator('input[value="asked"]')).toBeChecked();
    await expect(save).toBeEnabled();
    await save.click();
    await expect(save, "the saved policy is the form's new start").toBeDisabled({
      timeout: 120_000,
    });
    expect((await policyNow(stack, cookies)).policy.advice).toBe("asked");
  } finally {
    await restorePolicy(stack, cookies, initial);
  }
});

test("the owner sets how far Bots decide alone, and a Bot goes by it", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const company = { botId: null, team: null };
  const autonomy = page.locator('form#policy [data-section="autonomy"]');
  const deciderId = await createBot(
    stack,
    { profileName: `decider-${tag}`, name: `Decider ${tag}`, hue: 90, role: "", soul: "" },
    cookies,
  );
  try {
    await openLevels(page);
    await capture("policy-autonomy", openLevels);
    await expect(autonomy.locator('input[value="standard"]')).toBeChecked();
    await autonomy.locator('label:has(input[type="radio"][value="independent"])').click();
    // It holds at once: the page's own save button has nothing to send.
    await expect
      .poll(() => rpc(stack, "company/autonomy", { botId: deciderId, team: null }, cookies))
      .toEqual({ own: null, inherited: "independent" });
    await page.goto(`/bots/${deciderId}/about`);
    await expect(page.locator('[data-name="bot-autonomy"]')).toBeVisible({ timeout: 60_000 });
  } finally {
    await rpc(stack, "company/setAutonomy", { scope: company, level: null }, cookies);
    await rpc(stack, "botAdmin/delete", { botId: deciderId }, cookies, 300_000).catch(
      () => undefined,
    );
  }
});

test("a person writes what one Bot brings up, and clears what it learned", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const raiserId = await createBot(
    stack,
    { profileName: `raiser-${tag}`, name: `Raiser ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
  const now = async () => {
    const read = await rpc(stack, "company/initiative", { botId: raiserId }, cookies);
    return isRecord(read) ? { wishes: read.wishes, learned: read.learned } : null;
  };
  const section = (each: Page) => each.locator("#initiative");
  const open = async (each: Page) => {
    await each.goto(`/bots/${raiserId}/about`);
    await expect(section(each).locator('textarea[name="bot-wishes"]')).toBeEnabled({
      timeout: 60_000,
    });
  };
  try {
    await rpc(
      stack,
      "company/setInitiative",
      { botId: raiserId, learned: "Small invoices are no use." },
      cookies,
    );
    await open(page);
    await capture("bot-initiative", open);
    await section(page).locator('button[data-example="tone"]').click();
    const text = section(page).locator('textarea[name="bot-wishes"]');
    await expect(text).not.toHaveValue("");
    await text.fill("Nothing about invoices under 100");
    await section(page).locator('button[name="save-wishes"]').click();
    await expect.poll(now).toEqual({
      wishes: "Nothing about invoices under 100",
      learned: "Small invoices are no use.",
    });
    await section(page).locator('button[name="clear-learned"]').click();
    await expect.poll(async () => (await now())?.learned).toBeNull();
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: raiserId }, cookies, 300_000).catch(
      () => undefined,
    );
  }
});

test("a change to a Bot's instructions shows in the change log and is undone there", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Candid ${tag}`, hue: 200, role: "", soul: FIRST },
    cookies,
  );
  try {
    const changed = await rpc(
      stack,
      "botAdmin/setInstructions",
      { botId: testBotId, soul: SECOND },
      cookies,
      120_000,
    );
    expect(changed).toEqual({ changed: true });
    expect(await soulNow(stack, cookies)).toBe(SECOND);

    await page.goto("/settings/changes");
    const undo = page.locator('main li[id^="change-"]').first().locator('[data-action="undo"]');
    await expect(undo).toBeVisible({ timeout: 60_000 });
    await undo.click();
    // The undo also rebuilds the Bot's running prompts; its toast says the whole of it is done.
    await expect(page.locator("[data-sonner-toast]").last()).toBeVisible({ timeout: 120_000 });
    await expect.poll(() => soulNow(stack, cookies), { timeout: 120_000 }).toBe(FIRST);
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
      () => undefined,
    );
  }
});
