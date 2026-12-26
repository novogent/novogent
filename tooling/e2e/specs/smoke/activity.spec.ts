import { randomBytes } from "node:crypto";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The Activity page, for looking back. A Bot's line shows when it worked on a task. A task whose Bot asks another one shows the question and its
// answer on the task's page, and the company's list has one line for it with the answer folded.
// Elements are found by id and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const WORDS = `Is the room free ${tag}?`;

test("a question between two Bots shows on its task and in the company's list", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const from = fixtures.ada;
  const to = fixtures.bora;
  const { links } = (await rpc(stack, "botAccess/state", undefined, cookies)) as {
    links: { from: string; to: string }[];
  };
  const linked = links.some((each) => each.from === from && each.to === to);
  if (!linked)
    await rpc(stack, "botAccess/setLink", { from, to, allowed: true, expected: false }, cookies);

  const title = `Smoke talk ${tag} [[asks ${to}|${WORDS}]]`;
  const input = { title, body: "", botId: from, goalMode: false };
  const { id } = (await rpc(stack, "board/create", input, cookies, 60_000)) as { id: string };
  try {
    await page.goto(`/board/${id}`);
    const talk = page.locator('#card-between li[data-talk="answered"]');
    await expect(talk.locator("[data-asked]")).toContainText(WORDS, { timeout: 180_000 });
    await expect(talk.locator("[data-answer]")).toBeVisible();
    await capture("card-between", async (each) => {
      await each.goto(`/board/${id}`);
      await expect(each.locator("#card-between [data-answer]")).toBeVisible({ timeout: 60_000 });
    });

    await page.goto("/company");
    await page.locator('[data-rail] [data-menu="rail-more"]').click();
    await expect(page.locator('[data-rail-more="/company/activity"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("a#company-activity").click();
    await expect(page).toHaveURL(/\/company\/activity/);
    // The task's run is on its Bot's line, which opens to the task with its time. The page reads again
    // after a minute what Hermes had not recorded yet.
    const worked = page.locator(`#who-worked li[data-worked="${from}"]`);
    await expect(worked.locator('[data-bar="card"]').first()).toBeAttached({ timeout: 90_000 });
    await worked.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(worked.locator(`a[href="/board/${id}"]`).first()).toBeVisible();
    await page.locator('#who-worked input[value="week"]').check({ force: true });
    await expect(page).toHaveURL(/days=7/);
    await expect(worked.locator('[data-bar="card"]').first()).toBeAttached();
    await capture("activity-worked", async (each) => {
      await each.goto("/company/activity");
      await expect(each.locator('#who-worked [data-work="card"]').first()).toBeAttached({
        timeout: 60_000,
      });
    });
    await page.locator('input[value="between"]').check({ force: true });
    const line = page.locator("#between-bots li[data-talk]").filter({ hasText: WORDS }).first();
    await expect(line).toBeVisible({ timeout: 60_000 });
    await expect(line.locator("[data-answer]")).toBeHidden();
    await line.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(line.locator("[data-answer]")).toBeVisible();
    await expect(line.locator(`a[href="/board/${id}"]`)).toBeVisible();
    await capture("activity-between", async (each) => {
      await each.goto(new URL(page.url()).pathname + new URL(page.url()).search);
      await expect(each.locator("#between-bots li[data-talk]").first()).toBeVisible({
        timeout: 60_000,
      });
    });
  } finally {
    await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
    if (!linked)
      await rpc(stack, "botAccess/setLink", { from, to, allowed: false, expected: true }, cookies);
  }
});
