import type { Page, Route } from "@playwright/test";

import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// When a Bot answers on a messaging app, on that app's own page. No real app is contacted: the
// overview and the save are answered at the network level, and the server's side of both is held by
// packages/api/src/routers/messaging.test.ts. Elements are found by role, id and data attribute.

const OVERVIEW = /\/rpc\/messaging\/overview/;
const SAVE = /\/rpc\/messaging\/savePlatform/;

const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });

const off = {
  state: "off",
  problem: null,
  shared: false,
  username: null,
  mode: null,
  account: null,
};
const discord = {
  id: "discord",
  name: "Discord",
  description: "",
  guide: null,
  state: "on",
  problem: null,
  configured: true,
  shared: false,
  hermesSays: null,
  homeChannel: null,
  fields: [],
};
type Rules = Record<string, unknown>;

/** A Bot on Telegram and Discord, whose rules keep what is saved. */
async function onTwoApps(page: Page) {
  const rules: Record<string, Rules> = {
    telegram: { mention: false, free: [], allowed: [], together: false, strangers: "pair" },
    discord: { mention: null, free: [], allowed: ["1001"], together: false },
  };
  const saves: Rules[] = [];
  await page.route(OVERVIEW, (route) =>
    answer(route, {
      canManage: true,
      gateway: "running",
      restartNeeded: false,
      channels: { telegram: { ...off, state: "on", username: "ada_novogent_bot" }, whatsapp: off },
      platforms: [discord],
      rules,
      owners: {},
      accounts: {},
      provesSender: ["telegram"],
    }),
  );
  await page.route(SAVE, (route) => {
    const { json } = route.request().postDataJSON() as {
      json: { platform: string; rules: Rules };
    };
    saves.push(json.rules);
    rules[json.platform] = { ...rules[json.platform], ...json.rules };
    return answer(route, { ok: true, restart: "none" });
  });
  return saves;
}

const form = (page: Page) => page.locator("main #channel-rules");
const pick = (page: Page, value: string) =>
  form(page).locator(`input[type="radio"][value="${value}"]`);

async function open(page: Page, query: string) {
  await page.goto(`/bots/${fixtures.ada}/messaging${query}`);
  await expect(form(page)).toBeVisible({ timeout: 60_000 });
}

test("an owner sets when a Bot answers on Telegram, and Undo brings it back", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const saves = await onTwoApps(page);
  await open(page, "?channel=telegram");
  await capture("messaging-rules", async (each) => {
    await onTwoApps(each);
    await open(each, "?channel=telegram");
  });
  const submit = form(page).locator('button[type="submit"]');
  await expect(submit, "nothing changed yet").toBeDisabled();
  await expect(form(page).locator('[data-rule="free"]'), "every message is answered").toHaveCount(
    0,
  );

  // The keyboard moves between the choices.
  await pick(page, "always").focus();
  await page.keyboard.press("ArrowRight");
  await expect(pick(page, "mentioned")).toBeChecked();
  await form(page).locator('[data-rule="free"]').fill("-1001, -1002");
  await expect(form(page).getByRole("status")).toHaveCount(0);
  await pick(page, "ignore").check({ force: true });
  await expect(form(page).getByRole("status"), "this one restarts messaging").toBeVisible();
  await submit.click();
  await expect
    .poll(() => saves)
    .toEqual([{ mention: true, free: ["-1001", "-1002"], strangers: "ignore" }]);

  await page.locator("[data-sonner-toast] [data-action]").first().click();
  await expect.poll(() => saves[1]).toEqual({ mention: false, free: [], strangers: "pair" });
  await expect(pick(page, "always")).toBeChecked();
});

test("Discord offers no rule for strangers, and a refused save says so and keeps the choice", async ({
  page,
}) => {
  await onTwoApps(page);
  await open(page, "?platform=discord");
  await expect(pick(page, "ignore"), "Discord drops them by itself").toHaveCount(0);
  await expect(pick(page, "always"), "a value set by hand is not guessed").not.toBeChecked();
  await expect(pick(page, "mentioned")).not.toBeChecked();
  await page.unroute(SAVE);
  await page.route(SAVE, (route) => route.abort());
  await form(page).locator('[data-rule="allowed"]').fill("1002");
  await form(page).locator('button[type="submit"]').click();
  await expect(form(page).getByRole("alert")).toBeVisible({ timeout: 30_000 });
  await expect(form(page).locator('[data-rule="allowed"]')).toHaveValue("1002");
});
