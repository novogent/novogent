import type { Page, Route } from "@playwright/test";

import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// How a Bot works, on its own page for an owner. The settings and their saves are answered at the
// network level, so the shared development Bot keeps its own; the server's side is held by
// packages/api/src/routers/hermes-settings.test.ts. Elements are found by role, id and attribute.

const LIST = /\/rpc\/hermesSettings\/list/;
const SET = /\/rpc\/hermesSettings\/set/;

const answer = (route: Route, json: unknown, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ json }) });

const setting = (key: string, type: string, value: unknown, more: object = {}) => ({
  key,
  type,
  description: key,
  category: "general",
  options: null,
  value,
  standard: value,
  refused: null,
  held: null,
  ...more,
});

/** A Bot's settings, which keep what is set; a search finds the three advanced ones. */
async function settingsOf(page: Page) {
  const known = [
    setting("agent.max_turns", "any", null),
    setting("compression.enabled", "boolean", true),
    setting("compression.threshold", "number", 0.5),
    setting("agent.service_tier", "select", "", { options: ["", "normal", "fast"] }),
  ];
  const others = [
    setting("web.cache_ttl_minutes", "number", 20, { description: "Web → Cache Ttl Minutes" }),
    setting("model", "string", null, {
      refused: "model belongs to models.set",
      held: { by: "action", action: "models.set" },
    }),
    setting("approvals.mode", "select", null, {
      refused: "approvals.mode is guarded",
      held: { by: "guard", guard: "approvals" },
    }),
  ];
  const all = [...known, ...others];
  const saves: { key: string; value: unknown }[] = [];
  await page.route(LIST, (route) => {
    const { json } = route.request().postDataJSON() as {
      json: { keys?: string[]; search?: string };
    };
    const settings = json.keys ? known : json.search ? others : [];
    return answer(route, { sections: [], settings, found: settings.length });
  });
  await page.route(SET, (route) => {
    const { json } = route.request().postDataJSON() as { json: { key: string; value: unknown } };
    const held = all.find(({ key }) => key === json.key);
    if (!held) return route.abort();
    const before = held.value;
    held.value = json.value;
    saves.push({ key: json.key, value: json.value });
    return answer(route, {
      key: json.key,
      before,
      after: json.value,
      changed: true,
      applies: "nextSession",
    });
  });
  return saves;
}

const row = (page: Page, key: string) => page.locator(`main [data-setting="${key}"]`);

async function open(page: Page) {
  await page.goto(`/bots/${fixtures.ada}/settings`);
  await expect(row(page, "agent.max_turns")).toBeVisible({ timeout: 60_000 });
}

test("an owner changes how a Bot works, takes it back and returns to Hermes's default", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const saves = await settingsOf(page);
  await page.goto(`/bots/${fixtures.ada}/about`);
  await page.locator(`main a[href="/bots/${fixtures.ada}/settings"]`).click({ timeout: 60_000 });
  await expect(row(page, "agent.max_turns")).toBeVisible({ timeout: 60_000 });
  await capture("bot-settings", async (each) => {
    await settingsOf(each);
    await open(each);
  });
  await expect(row(page, "delegation.max_iterations"), "Hermes does not have it").toHaveCount(0);

  await row(page, "agent.max_turns").getByRole("combobox").click();
  await page.locator('[role="option"][data-value="50"]').click();
  await expect.poll(() => saves).toEqual([{ key: "agent.max_turns", value: 50 }]);
  await expect(row(page, "agent.max_turns").locator('[data-action="reset"]')).toBeVisible();
  await page.locator("[data-sonner-toast] [data-action]").first().click();
  await expect.poll(() => saves[1]).toEqual({ key: "agent.max_turns", value: null });

  await row(page, "compression.enabled").getByRole("switch").click();
  await expect.poll(() => saves[2]).toEqual({ key: "compression.enabled", value: false });
  await row(page, "compression.enabled").locator('[data-action="reset"]').click();
  await expect.poll(() => saves[3]).toEqual({ key: "compression.enabled", value: true });
});

test("a search finds the rest: one is changed, an owned one links away and a guarded one says why", async ({
  page,
}) => {
  const saves = await settingsOf(page);
  await open(page);
  await page.locator('input[name="settings-search"]').fill("web cache");
  await page.locator('[id="setting-web.cache_ttl_minutes"]').click();
  const sheet = page.getByRole("dialog");
  const value = sheet.locator('input[name="setting-value"]');
  await value.fill("soon");
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet.getByRole("alert"), "not a number").toBeVisible();
  await value.fill("45");
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toHaveCount(0);
  expect(saves).toEqual([{ key: "web.cache_ttl_minutes", value: 45 }]);

  await page.locator('[id="setting-approvals.mode"]').click();
  await expect(sheet.locator("form")).toHaveCount(0);
  await expect(sheet.locator('[data-action="open-page"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator('[id="setting-model"]').click();
  await sheet.locator('[data-action="open-page"]').click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/about$`));
});
