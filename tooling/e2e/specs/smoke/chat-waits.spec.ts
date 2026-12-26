import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// "Tell me when": a person asks in the chat, the Bot waits for a task without a model, and the chat
// goes on by itself once. The server looks once a minute, so each part takes about that long.

test.describe.configure({ timeout: 420_000 });

const tag = randomBytes(3).toString("hex");
const waiting = (page: Page, label: string) =>
  page.locator('[data-wait="waiting"]').filter({ hasText: label });

async function ask(page: Page, input: object): Promise<void> {
  const action = JSON.stringify({ action: "waits.set", input });
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(`Tell me when [[scenario: call run_novogent_action|${action}]]`);
  await composer.press("Enter");
}

test("a wait on a task goes on with the chat once, one ends at its deadline, and one is canceled", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const made: string[] = [];
  const add = async (name: string) => {
    const input = { title: `${name} ${tag}`, botId: null };
    const { id } = (await rpc(stack, "board/create", input, cookies)) as { id: string };
    made.push(id);
    return id;
  };
  try {
    const list = await add("Smoke price list");
    const plan = await add("Smoke plan");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/bots/${fixtures.ada}`);
    const met = `Bora's price list ${tag}`;
    const missed = `Bora's plan ${tag}`;
    const left = `Bora's draft ${tag}`;
    const on = (cardId: string, label: string) => ({
      condition: { kind: "card", cardId, states: ["done"] },
      label,
      next: "Write the offer",
    });
    await ask(page, on(list, met));
    await expect(waiting(page, met)).toBeVisible({ timeout: 120_000 });
    await capture("chat-waits", async (each) => {
      await each.goto(`/bots/${fixtures.ada}`);
      await expect(waiting(each, met)).toBeVisible({ timeout: 60_000 });
    });

    await ask(page, on(plan, left));
    await expect(waiting(page, left)).toBeVisible({ timeout: 120_000 });
    await waiting(page, left).locator('[data-action="cancel-wait"]').click();
    await expect(waiting(page, left)).toHaveCount(0);

    const until = new Date(Date.now() + 75_000).toISOString();
    await ask(page, { ...on(plan, missed), until });
    await rpc(stack, "board/move", { id: list, to: "done" }, cookies);
    const ends = page.locator('[data-wake="wait"]');
    await expect(ends.filter({ hasText: met })).toHaveCount(1, { timeout: 180_000 });
    await expect(waiting(page, met)).toHaveCount(0);
    await expect(ends.filter({ hasText: missed })).toHaveCount(1, { timeout: 180_000 });
    await expect(waiting(page, missed)).toHaveCount(0);
    await expect(ends.filter({ hasText: left })).toHaveCount(0);
  } finally {
    for (const id of made)
      await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
  }
});
