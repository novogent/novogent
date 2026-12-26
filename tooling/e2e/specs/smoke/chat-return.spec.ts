import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// "I look at the export again at 15:40": a Bot comes back to a topic at its time and knows what was
// said there, does not when somebody writes first, and never after a cancel on the Routines page.
// The server looks once a minute, so each part takes about that long.

test.describe.configure({ timeout: 480_000 });

const tag = randomBytes(3).toString("hex");
const label = (what: string) => `${what} ${tag}`;
const card = (page: Page, state: string, text: string) =>
  page.locator(`[data-wait="${state}"]`).filter({ hasText: text });

async function say(page: Page, text: string): Promise<void> {
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(text);
  await composer.press("Enter");
}

async function comeBack(
  page: Page,
  given: { label: string; inMs: number; next?: string; unlessWritten?: boolean },
): Promise<void> {
  const input = {
    condition: { kind: "time", unlessWritten: given.unlessWritten ?? false },
    label: given.label,
    next: given.next ?? "Look at the export",
    until: new Date(Date.now() + given.inMs).toISOString(),
  };
  // A marker inside the marker would close it, so its brackets go as JSON escapes.
  const call = JSON.stringify({ action: "waits.set", input })
    .replaceAll("[[", "\\u005b\\u005b")
    .replaceAll("]]", "\\u005d\\u005d");
  await say(page, `Come back later [[scenario: call run_novogent_action|${call}]]`);
}

test("a Bot comes back to a topic with its history, unless somebody writes or cancels first", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const { id: topic } = (await rpc(
    stack,
    "topics/create",
    { botId: fixtures.ada, title: label("Export") },
    cookies,
  )) as { id: string };
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/bots/${fixtures.ada}?topic=${topic}`);
    await say(page, `The export is called ${label("harbour")}`);
    await expect(page.getByText("Fake reply:").first()).toBeVisible({ timeout: 120_000 });

    const kept = label("check the export");
    await comeBack(page, {
      label: kept,
      inMs: 75_000,
      next: `[[scenario: earlier ${label("harbour")}]]`,
    });
    await expect(card(page, "waiting", kept)).toBeVisible({ timeout: 60_000 });
    await capture("chat-return", async (each) => {
      await each.goto(`/bots/${fixtures.ada}?topic=${topic}`);
      await expect(card(each, "waiting", kept)).toBeVisible({ timeout: 60_000 });
    });
    await expect(page.locator('[data-wake="wait"]').filter({ hasText: kept })).toHaveCount(1, {
      timeout: 180_000,
    });
    await expect(
      page.getByText(`Earlier in this chat: The export is called ${label("harbour")}`),
    ).toBeVisible({ timeout: 60_000 });
    await expect(card(page, "waiting", kept)).toHaveCount(0);

    const needless = label("ask again");
    await comeBack(page, { label: needless, inMs: 3_600_000, unlessWritten: true });
    await expect(card(page, "waiting", needless)).toBeVisible({ timeout: 60_000 });
    await say(page, "Here is the answer already");
    await expect(card(page, "written", needless)).toBeVisible({ timeout: 150_000 });

    const left = label("look once more");
    await comeBack(page, { label: left, inMs: 3_600_000 });
    await expect(card(page, "waiting", left)).toBeVisible({ timeout: 60_000 });
    await page.goto("/routines");
    const row = page.locator("#chat-waits li").filter({ hasText: left });
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.locator('[data-action="cancel-wait"]').click();
    await expect(row).toHaveCount(0);
  } finally {
    await rpc(
      stack,
      "topics/archive",
      { botId: fixtures.ada, topic, archived: true },
      cookies,
    ).catch(() => undefined);
  }
});
