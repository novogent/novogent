import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";

import { rpc, type StateCookie } from "../../src/account.ts";
import { createdChat } from "../../src/chat.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot shared as a template by link and made again from that link: ada shares its instructions
// and one routine made for this run, the link is read and reviewed on /bots/from-link, and the new
// Bot arrives with the routine paused. Stopping the share closes the link. The run deletes the new
// Bot and the routine and stops its share before it ends.

test.describe.configure({ mode: "serial", timeout: 600_000 });

const ACT = { timeout: 30_000 };
const sheet = (page: Page) => page.locator("dialog[open]").last();
const word = randomBytes(3).toString("hex");
const ROUTINE = `Template ${word} digest`;
const ADDRESS = `books.${word}@kuzey-books.com`;

/** The ids of ada's open template links. */
async function openShares(stack: StackUrls, cookies: readonly StateCookie[]): Promise<string[]> {
  const value = await rpc(stack, "templates/shares", { botId: fixtures.ada }, cookies);
  if (!Array.isArray(value)) throw new Error("templates/shares: no list");
  return value.flatMap((share: unknown) =>
    typeof share === "object" && share !== null && "id" in share && typeof share.id === "string"
      ? [share.id]
      : [],
  );
}

/** The named routine of a Bot and its status, as the API lists it. */
async function routineOf(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  botId: string,
): Promise<{ id: string; status: unknown } | null> {
  const value = await rpc(stack, "routines/list", { botId }, cookies);
  const rows =
    typeof value === "object" && value !== null && "routines" in value ? value.routines : null;
  if (!Array.isArray(rows)) throw new Error("routines/list: no routines");
  for (const row of rows as unknown[]) {
    if (typeof row !== "object" || row === null) continue;
    if (!("name" in row) || row.name !== ROUTINE || !("id" in row)) continue;
    if (typeof row.id === "string")
      return { id: row.id, status: "status" in row ? row.status : null };
  }
  return null;
}

async function openShareSheet(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.ada}/about`);
  await expect(page.locator(`main a[href="/bots/${fixtures.ada}"]`)).toBeVisible({
    timeout: 60_000,
  });
  await page.locator("main #bot-share-template").click(ACT);
  await expect(sheet(page).locator("[data-share-template]")).toBeVisible({ timeout: 60_000 });
}

async function readLink(page: Page, link: string): Promise<void> {
  await page.goto("/bots/from-link");
  await page.locator('main input[name="template-link"]').fill(link);
  await page.locator("main [data-template-read]").click(ACT);
}

test("a Bot shared by link is reviewed part by part and made again, its routine paused", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const before = new Set(await openShares(stack, cookies));
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: fixtures.ada,
      name: ROUTINE,
      when: { kind: "time", hour: 3, minute: 15, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: {
        kind: "own",
        instruction: `Write the ${word} digest in one line. Send it to ${ADDRESS}. password: ask the office`,
      },
    },
    cookies,
    60_000,
  )) as { id: string };
  let botId = "";

  try {
    // Share: only the instructions and this run's routine.
    await openShareSheet(page);
    const picker = sheet(page).locator("[data-share-template]");
    // The first switch is the instructions; every other part but the routine is turned off.
    const switches = picker.locator('[role="switch"]');
    const total = await switches.count();
    for (let index = 1; index < total; index += 1) {
      const each = switches.nth(index);
      if (
        (await each.getAttribute("aria-label")) !== ROUTINE &&
        (await each.getAttribute("aria-checked")) === "true"
      )
        await each.click();
    }
    await expect(picker.getByRole("switch", { name: ROUTINE })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(picker.locator('[role="switch"]').first()).toHaveAttribute("aria-checked", "true");
    await picker.locator("[data-share-create]").click(ACT);

    // The routine's address and its sentence about a password come up before the link is made.
    const finds = picker.locator("[data-share-review]");
    const address = finds.locator('[data-share-find="email"]').filter({ hasText: ADDRESS });
    await expect(address).toBeVisible({ timeout: 60_000 });
    const sentence = finds.locator('[data-share-find="looksLikeKey"]').filter({
      hasText: "ask the office",
    });
    await sentence.locator('input[type="radio"][value="keep"]').check({ force: true, ...ACT });
    await expect(sentence.locator('input[name="replacement"]')).toHaveCount(0);
    await address.locator('input[name="replacement"]').fill("[books]");
    await finds.locator("[data-share-reviewed]").click(ACT);
    const field = picker.locator('input[name="template-link"]');
    await expect(field).toHaveValue(/\/api\/templates\/[\w-]{43}$/, { timeout: 60_000 });
    const link = await field.inputValue();
    await expect(picker.locator('[data-action="stop-share"]').first()).toBeVisible();
    await capture("share", async (each) => {
      await openShareSheet(each);
    });

    // Read: every part is shown before anything is added.
    await page.keyboard.press("Escape");
    await page.goto("/bots/new");
    await page.locator("main [data-from-link]").click(ACT);
    await expect(page).toHaveURL(/\/bots\/from-link$/);
    await readLink(page, link);
    const review = page.locator('main [data-template-review="novogent"]');
    await expect(review).toBeVisible({ timeout: 60_000 });
    await expect(review.locator("[data-template-instructions]")).not.toBeEmpty();
    await expect(review.locator("[data-template-routine]")).toHaveCount(1);
    await expect(review.locator("[data-template-routine]")).toContainText(`${word} digest`);
    await expect(review.locator("[data-template-routine]")).toContainText("Send it to [books].");
    await expect(review).not.toContainText(ADDRESS);
    await expect(review.locator("[data-template-replaced]")).toBeVisible();
    await expect(review.locator("[data-template-skill]")).toHaveCount(0);
    await capture("review", async (each) => {
      await readLink(each, link);
      await expect(each.locator("main [data-template-review]")).toBeVisible({ timeout: 60_000 });
    });

    // Install as a new Bot; the routine arrives under it, paused.
    await review.locator('input[name="template-bot-name"]').fill(`Tpl ${word}`);
    await review.locator("[data-template-install]").click(ACT);
    botId = (await createdChat(page, stack, cookies, `tpl-${word}`)).id;
    await expect
      .poll(async () => (await routineOf(stack, cookies, botId))?.status, { timeout: 60_000 })
      .toBe("paused");

    // Stop: the link no longer reads.
    await openShareSheet(page);
    const rows = sheet(page).locator('[data-action="stop-share"]');
    const count = await rows.count();
    await rows.first().click(ACT);
    await expect(rows).toHaveCount(count - 1, { timeout: 30_000 });
    await readLink(page, link);
    await expect(page.locator('main input[name="template-link"]')).toHaveAttribute(
      "aria-invalid",
      "true",
      { timeout: 60_000 },
    );
    await expect(page.locator("main [data-template-review]")).toHaveCount(0);
  } finally {
    for (const id of await openShares(stack, cookies).catch(() => []))
      if (!before.has(id))
        await rpc(stack, "templates/stop", { id }, cookies).catch(() => undefined);
    await rpc(stack, "routines/remove", { botId: fixtures.ada, routineId: made.id }, cookies).catch(
      () => undefined,
    );
    if (botId)
      await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});
