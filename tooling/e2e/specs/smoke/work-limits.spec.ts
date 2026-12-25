import { randomBytes } from "node:crypto";

import { rpc, type StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The limits on work (the Budget module), which count starts and tokens and so hold on a plan too.
// The workspace's limit on starts is set one above what already started, so bora's one routine run
// reaches it: the routine waits, one card for the owner names what started most, a message in the
// chat is still answered, and "Allow more today" lets the work go on. The limit is put back at the
// end. Elements are found by id, name and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
let routineId: string | undefined;

interface Limits {
  starts: { amount: number | null; used: number; reachedAt: number | null };
  uses: { botId: string | null; amount: number; period: string }[];
}
const limitsNow = async (stack: StackUrls, cookies: readonly StateCookie[]) =>
  (await rpc(stack, "budget/limits", undefined, cookies)) as Limits;

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "budget/setLimit", { of: "starts", amount: 500 }, cookies);
  if (routineId)
    await rpc(stack, "routines/remove", { botId: fixtures.bora, routineId }, cookies).catch(
      () => undefined,
    );
});

test("the owner limits the use of a Bot as a multiple of its ordinary day and removes it", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const open = async (each: typeof page) => {
    await each.goto("/company/budget");
    await each.locator(`[id="budget-bot-${fixtures.bora}"] [data-action="edit-budget"]`).click();
    await each.locator('form[data-budget-editor] input[value="use"]').check({ force: true });
    await expect(each.locator("form[data-use-limit]")).toBeVisible({ timeout: 60_000 });
  };
  await open(page);
  await capture("use-limit", open);
  await page.locator('form[data-use-limit] button[type="submit"]').click();
  await expect
    .poll(async () => (await limitsNow(stack, cookies)).uses.map(({ botId }) => botId))
    .toEqual([fixtures.bora]);
  await open(page);
  await page.locator('form[data-use-limit] [data-action="remove-limit"]').click();
  await expect.poll(async () => (await limitsNow(stack, cookies)).uses).toEqual([]);
});

test("a routine past the limit on starts waits with one card, and the chat still answers", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const { starts } = await limitsNow(stack, cookies);
  await page.goto("/company/budget");
  const field = page.locator('#starts-limit input[name="starts"]');
  await expect(field).toBeVisible({ timeout: 60_000 });
  await field.fill("0");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill(String(starts.used + 1));
  await field.press("Enter");
  await expect
    .poll(async () => (await limitsNow(stack, cookies)).starts.amount)
    .toBe(starts.used + 1);

  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.bora,
      name: `Smoke limit ${tag}`,
      when: { kind: "time", hour: 3, minute: 15, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: "Say hello in one line." },
    },
    cookies,
    60_000,
  )) as { id: string };
  routineId = made.id;
  await rpc(stack, "routines/runNow", { botId: fixtures.bora, routineId }, cookies, 60_000);
  await expect
    .poll(async () => (await limitsNow(stack, cookies)).starts.reachedAt !== null, {
      timeout: 90_000,
      message: "the run counts as a start and reaches the limit",
    })
    .toBe(true);
  await expect
    .poll(
      async () => {
        const list = (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies)) as {
          routines: { id: string; waits?: { cause: string } }[];
        };
        return list.routines.find(({ id }) => id === routineId)?.waits?.cause;
      },
      { timeout: 90_000, message: "the routine waits for the limit" },
    )
    .toBe("allowance");

  const card = page.locator('#for-you-limits [data-limit="starts"]');
  await page.goto("/waiting");
  await expect(card).toHaveCount(1, { timeout: 60_000 });
  await expect(card.locator('[data-action="allow-more"]')).toBeVisible();
  await capture("limit-reached", async (each) => {
    await each.goto("/waiting");
    await expect(each.locator('#for-you-limits [data-limit="starts"]')).toBeVisible({
      timeout: 60_000,
    });
  });

  await page.goto(`/bots/${fixtures.bora}`);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const replies = page.getByRole("log").locator("article");
  const before = await replies.count();
  await composer.fill(`Still there? ${tag}`);
  await composer.press("Enter");
  await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
    timeout: 120_000,
  });
  await expect.poll(() => replies.count(), { timeout: 60_000 }).toBeGreaterThan(before + 1);

  await page.goto("/waiting");
  await card.locator('[data-action="allow-more"]').click();
  await expect(card).toHaveCount(0, { timeout: 60_000 });
});
