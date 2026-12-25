import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { policyNow, rpc } from "../../src/account.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// Only services that a plan covers, and what a plan costs a month (ADR-024), on the development
// Hermes with the fake model. The fake model is a server of the company's own, so the switch keeps
// it and stops no Bot. A service billed per call has no stand-in here: the refusal of its requests
// is proved in hermes-plugin/tests/test_plans_only.py. Elements are found by id, name and data
// attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const PLANS_FILE = join(devHermesHome, "novogent", "plans-only.json");
const PLAN = "openai-codex";

const plansSwitch = (page: Page) => page.locator('#plans-only [role="switch"]');

async function openPolicy(page: Page): Promise<void> {
  await page.goto("/company/policy");
  await expect(page.locator('form#policy [data-level="act"]')).toBeVisible({ timeout: 60_000 });
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const now = await policyNow(stack, cookies);
  if (now.policy.plansOnly)
    await rpc(
      stack,
      "company/setPolicy",
      { policy: { ...now.policy, plansOnly: false }, updatedAt: now.updatedAt },
      cookies,
      120_000,
    );
  await rpc(stack, "budget/setPlanPrice", { service: PLAN, price: null }, cookies);
});

test("an owner keeps Bots to the services a plan covers", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  await openPolicy(page);
  await expect(plansSwitch(page)).toHaveAttribute("aria-checked", "false");
  await plansSwitch(page).focus();
  await page.keyboard.press("Space");
  await expect(plansSwitch(page)).toHaveAttribute("aria-checked", "true");
  await page.locator('button[type="submit"][form="policy"]').click();
  await expect(page.locator('[data-policy-status="saved"]')).toBeVisible({ timeout: 60_000 });
  const { cookies } = await owner.session();
  expect((await policyNow(stack, cookies)).policy.plansOnly).toBe(true);
  // The file Novogent's plugin checks every request against names the company's own server.
  await expect
    .poll(() => JSON.stringify(JSON.parse(readFileSync(PLANS_FILE, "utf8"))), { timeout: 60_000 })
    .toContain("127.0.0.1");
  await capture("policy-plans-only", async (each) => {
    await openPolicy(each);
    await expect(plansSwitch(each)).toHaveAttribute("aria-checked", "true");
  });
});

test("a plan's monthly price stands on the Budget page", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const price = { name: "ChatGPT", amount: 2_000, currency: "USD" };
  await rpc(stack, "budget/setPlanPrice", { service: PLAN, price }, cookies);
  await page.goto("/company/budget");
  const row = page.locator(`#plan-prices [data-plan="${PLAN}"]`);
  await expect(row).toContainText("20", { timeout: 60_000 });
  await row.locator('[data-action="edit-plan"]').click();
  await row.locator('input[name="amount"]').fill("0");
  await expect(row.getByRole("alert")).toBeVisible();
  await row.locator('input[name="amount"]').fill("35");
  await row.locator('button[type="submit"]').click();
  await expect(row).toContainText("35", { timeout: 30_000 });
  await capture("budget-plans", async (each) => {
    await each.goto("/company/budget");
    await expect(each.locator("#plan-prices")).toBeVisible({ timeout: 60_000 });
  });
});
