import { randomBytes } from "node:crypto";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot that makes the same call over and over. The fake model's `again` scenario searches for the
// same file; Hermes refuses the fourth search and every one after it. One refusal is one quiet line in the chat; a routine
// that does the same is one item in For you, which a person can close.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
let routineId: string | undefined;

test.afterAll(async ({ stack, owner }) => {
  if (!routineId) return;
  const { cookies } = await owner.session();
  await rpc(stack, "routines/remove", { botId: fixtures.bora, routineId }, cookies).catch(
    () => undefined,
  );
});

test("a chat shows once that the Bot changes its approach, also after a reload", async ({
  page,
}) => {
  await page.goto(`/bots/${fixtures.ada}`);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const lines = page.getByRole("log").locator('[data-event="repeat"]');
  const before = await lines.count();
  await composer.fill(`${tag} [[scenario: again 4]]`);
  await composer.press("Enter");
  await expect(lines).toHaveCount(before + 1, { timeout: 120_000 });
  await expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
    timeout: 120_000,
  });
  await page.reload();
  await expect(lines.last()).toBeVisible({ timeout: 60_000 });
});

test("a routine that repeats itself is one item in For you until a person lets it go on", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.bora,
      name: `Smoke repeat ${tag}`,
      when: { kind: "time", hour: 3, minute: 25, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: "[[scenario: again 7]]" },
    },
    cookies,
    60_000,
  )) as { id: string };
  routineId = made.id;
  await rpc(stack, "routines/runNow", { botId: fixtures.bora, routineId }, cookies, 60_000);
  const item = page.locator(
    `#for-you-repeats [data-repeat="routine"][data-bot="${fixtures.bora}"]`,
  );
  await page.goto("/waiting");
  await expect(item).toHaveCount(1, { timeout: 120_000 });
  await expect(item).toContainText(tag);
  await expect(item.locator('[data-action="stop-repeat"]')).toBeVisible();
  await capture("repeating", async (each) => {
    await each.goto("/waiting");
    await expect(each.locator("#for-you-repeats")).toBeVisible({ timeout: 60_000 });
  });
  await item.locator('[data-action="leave-repeat"]').click();
  await expect(item).toHaveCount(0, { timeout: 60_000 });
});
