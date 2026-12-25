import { randomBytes } from "node:crypto";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// What a Bot follows, from the row on its page. A task and the routine that names it are one matter;
// it is paused, goes on, opens to its history and ends. Elements are found by id and data attributes.

test.describe.configure({ mode: "serial", timeout: 180_000 });

test("a task and its routine are one matter that is paused and ended from its row", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const botId = fixtures.ada;
  const tag = randomBytes(3).toString("hex");
  const input = { title: `Smoke sofa ${tag}`, body: "", botId: null, goalMode: false };
  const { id } = (await rpc(stack, "board/create", input, cookies, 60_000)) as { id: string };
  const routine = (await rpc(
    stack,
    "routines/create",
    {
      botId,
      name: `Smoke look ${tag}`,
      when: { kind: "every", minutes: 10_000 },
      from: { kind: "own", instruction: `Follow up the task ${id}.` },
    },
    cookies,
    60_000,
  )) as { id: string };
  try {
    await page.goto(`/bots/${botId}/about`);
    await page.locator("a#bot-following").click();
    await expect(page).toHaveURL(/\/following/);
    const matter = page.locator(`#following li[data-matter="card:${id}"]`);
    await expect(matter).toHaveCount(1, { timeout: 60_000 });
    await expect(matter).toContainText(tag);

    await matter.locator('[data-action="pause-matter"]').click();
    await expect(matter.locator('[data-action="resume-matter"]')).toBeVisible({ timeout: 60_000 });
    await matter.locator('[data-action="resume-matter"]').click();
    await expect(matter.locator('[data-action="pause-matter"]')).toBeVisible({ timeout: 60_000 });

    await matter.locator('[data-action="open-matter"]').focus();
    await page.keyboard.press("Enter");
    await expect(matter.locator('[data-entry="card"]').first()).toBeVisible({ timeout: 60_000 });
    await expect(matter.locator(`a[href="/board/${id}"]`)).toBeVisible();
    await expect(matter.locator(`a[href="/bots/${botId}/routines/${routine.id}"]`)).toBeVisible();
    await capture("bot-following", async (each) => {
      await each.goto(`/bots/${botId}/following?matter=${encodeURIComponent(`card:${id}`)}`);
      await expect(each.locator('#following [data-entry="card"]').first()).toBeVisible({
        timeout: 60_000,
      });
    });

    await matter.locator('[data-action="end-matter"]').click();
    await page.locator('dialog[open] [data-action="confirm-end"]').click();
    await expect(matter).toHaveCount(0, { timeout: 60_000 });
  } finally {
    await rpc(stack, "routines/remove", { botId, routineId: routine.id }, cookies).catch(
      () => undefined,
    );
    await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
  }
});
