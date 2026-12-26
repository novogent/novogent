import { randomBytes } from "node:crypto";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// A Bot with a routine is deleted and leaves every list; the Deleted page brings it back with its
// chat and its routine paused, and a second delete is made final from there.

test.describe.configure({ timeout: 900_000 });

test("a deleted Bot comes back with its chat and a paused routine", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const tag = randomBytes(3).toString("hex");
  const name = `Kept ${tag}`;
  const botId = await createBot(
    stack,
    { profileName: `kept-${tag}`, name, hue: 60, role: "", soul: "" },
    cookies,
  );
  const words = `Remember the number ${tag}`;
  await rpc(stack, "bots/send", { botId, text: words }, cookies);
  const chat = async () =>
    JSON.stringify(await rpc(stack, "bots/history", { botId }, cookies).catch(() => ""));
  await expect.poll(chat, { timeout: 120_000 }).toContain(words);
  await rpc(
    stack,
    "routines/create",
    {
      botId,
      name: `Check ${tag}`,
      when: { kind: "time", hour: 3, minute: 15, days: [1] },
      from: { kind: "own", instruction: "Check the shop." },
    },
    cookies,
    60_000,
  );

  await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000);
  await page.goto("/bots");
  await expect(page.locator("[data-bot-card]").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(`a[href="/bots/${botId}"]`)).toHaveCount(0);

  const row = page.locator('[id^="deleted-"]').filter({ hasText: name });
  await capture("deleted-bot", async (each) => {
    await each.goto("/settings/deleted");
    await expect(each.locator('[id^="deleted-"]').filter({ hasText: name })).toBeVisible({
      timeout: 60_000,
    });
  });
  await page.goto("/settings/deleted");
  await row.locator("[data-action=restore-deleted]").click({ timeout: 60_000 });
  await expect(row).toHaveCount(0, { timeout: 180_000 });
  await expect.poll(chat, { timeout: 60_000 }).toContain(words);
  const { routines } = (await rpc(stack, "routines/list", { botId }, cookies)) as {
    routines: { status: string }[];
  };
  expect(routines.map((routine) => routine.status)).toEqual(["paused"]);

  await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000);
  await page.goto("/settings/deleted");
  await row.locator("[data-action=deleted-options]").click({ timeout: 60_000 });
  await page.locator("[data-action=purge-deleted]").click();
  await page.locator("dialog[open] [data-action=purge-deleted-confirm]").click();
  await expect(row).toHaveCount(0, { timeout: 180_000 });
});
