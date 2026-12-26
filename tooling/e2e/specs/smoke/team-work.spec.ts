import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc, type StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// A team's model and its pause (ADR-024) on the development Hermes, with three Bots this spec
// makes: a lead, its report and one outside the team. The owner gives the team a model on the
// chart, which reaches the Bots without a choice of their own, and pauses the team, which stops
// its Bots alone. Elements are found by data attributes and the fake models' names.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const bots = { lead: "", report: "", outside: "" };
const SECOND = "novogent-fake-2";

const sheet = (page: Page) => page.locator("dialog[open]");

async function modelOf(stack: StackUrls, cookies: readonly StateCookie[], botId: string) {
  const read = (await rpc(stack, "models/options", { botId }, cookies)) as {
    current: { model: string } | null;
  };
  return read.current?.model;
}

async function stops(stack: StackUrls, cookies: readonly StateCookie[]) {
  const state = (await rpc(stack, "budget/state", undefined, cookies)) as {
    bots: { botId: string; stoppedBy: string | null }[];
  };
  const by = (id: string) => state.bots.find((bot) => bot.botId === id)?.stoppedBy ?? null;
  return [by(bots.lead), by(bots.report), by(bots.outside)];
}

async function openLead(page: Page): Promise<void> {
  await page.goto("/company/organization");
  await page.locator(`[data-member="bot:${bots.lead}"]`).click({ timeout: 60_000 });
  await expect(page.locator('[data-action="team-model"]')).toBeVisible();
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const key of ["lead", "report", "outside"] as const)
    bots[key] = await createBot(
      stack,
      { profileName: `${key}-${tag}`, name: `${key} ${tag}`, hue: 140, role: "", soul: "" },
      cookies,
    );
  await rpc(
    stack,
    "organization/set",
    { key: `bot:${bots.report}`, reportsTo: `bot:${bots.lead}` },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "budget/pauseTeam", { team: `bot:${bots.lead}`, paused: false }, cookies).catch(
    () => undefined,
  );
  for (const botId of Object.values(bots))
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
});

test("a team's model reaches its Bots without a choice of their own, and the Bot's page says so", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  await openLead(page);
  await capture("team-work", openLead);
  await page.locator('[data-action="team-model"]').click();
  const picker = sheet(page).last();
  await expect(picker.locator("[data-model-option]").first()).toHaveAttribute(
    "aria-checked",
    "true",
    { timeout: 60_000 },
  );
  await picker.getByRole("radio", { name: "Novogent Fake 2" }).click();
  await expect.poll(() => modelOf(stack, cookies, bots.report)).toBe(SECOND);
  expect(await modelOf(stack, cookies, bots.lead)).toBe(SECOND);
  expect(await modelOf(stack, cookies, bots.outside)).not.toBe(SECOND);

  await page.goto(`/bots/${bots.report}/about`);
  await expect(page.locator("[data-model-source]")).toContainText(`lead ${tag}`, {
    timeout: 60_000,
  });

  // The change log takes it back, and the team's Bots follow the workspace again.
  await page.goto("/settings/changes");
  await page
    .locator('main li[id^="change-"]')
    .filter({ hasText: `lead ${tag}` })
    .first()
    .locator('[data-action="undo"]')
    .click({ timeout: 60_000 });
  await expect.poll(() => modelOf(stack, cookies, bots.report)).not.toBe(SECOND);
});

test("a paused team stops its Bots alone until the owner lets it work again", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  await openLead(page);
  await page.locator('[data-action="pause-team"]').click();
  await expect(page.locator('[data-action="resume-team"]')).toBeVisible({ timeout: 60_000 });
  // The button changes as it is pressed, before the server has stopped the Bots.
  await expect.poll(() => stops(stack, cookies)).toEqual(["teamPause", "teamPause", null]);
  await capture("team-paused", openLead);

  // A routine of a Bot outside the team still runs.
  const { id: routineId } = (await rpc(
    stack,
    "routines/create",
    {
      botId: bots.outside,
      name: `Outside ${tag}`,
      when: { kind: "time", hour: 3, minute: 15, days: [1] },
      from: { kind: "own", instruction: "Say hello." },
    },
    cookies,
    60_000,
  )) as { id: string };
  const routine = { botId: bots.outside, routineId };
  await rpc(stack, "routines/runNow", routine, cookies, 60_000);
  await expect
    .poll(
      async () => {
        const runs = (await rpc(stack, "routines/runs", routine, cookies)) as {
          endedAt: number | null;
        }[];
        return runs.some((run) => run.endedAt !== null);
      },
      { timeout: 120_000 },
    )
    .toBe(true);

  await page.locator('[data-action="resume-team"]').click();
  await expect(page.locator('[data-action="pause-team"]')).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => stops(stack, cookies)).toEqual([null, null, null]);
});
