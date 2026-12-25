import { randomBytes } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  policyNow,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { choose, selectNamed } from "../../src/controls.ts";
import { workingFolder } from "../../src/files.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Reports (ADR-024) on the development Hermes with the fake model. The superadmin picks a spec Bot
// to write the reviews; Hermes's cron then holds both reviews and the morning brief on that Bot.
// Running them publishes the nightly review, after the Bot writes what it learned into a skill,
// and the weekly review; each arrives on the open Reports screen and reads formatted, with reading
// aloud. The morning brief arrives on the Hub as cards. A week's
// scorecard comes from a goal's measurement. An invited member reads the choice and cannot change
// it, and undoing the choice in the change log takes both reviews off the Bot. Elements are found
// by id, name, value and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `reviewer-${tag}`;
let testBotId: string;
const PERSON = `Smoke reports ${tag}`;
const GOAL = `Smoke orders ${tag}`;
const SOURCE = `sales/orders-${tag}.md`;
const MARKS = {
  weekly: "Novogent weekly review.",
  nightly: "Novogent nightly review.",
  brief: "Novogent morning brief.",
} as const;

let member: StateCookie[] = [];
// The review Bot writes new skills into the company's know-how; the run takes its own away.
const learned = () => join(workingFolder(), "skills", "check-covers-first");
let learnedBefore = true;
const goalIds: string[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

interface Routine {
  id: string;
  name: string;
  instruction: string;
  scheduleText: string;
}
interface Report {
  id: string;
  kind: string;
  botId: string;
  title: string;
}
interface ReportsState {
  scorecards: { weekStart: number; measured: number; goals: number }[];
  reports: Report[];
  reviewBot: string | null;
}

async function reportsState(
  stack: StackUrls,
  cookies: readonly StateCookie[],
): Promise<ReportsState> {
  const state = await rpc(stack, "reports/state", {}, cookies);
  if (!isRecord(state) || !Array.isArray(state.reports)) throw new Error("No reports state.");
  return state as unknown as ReportsState;
}

/** Novogent's reviews on a Bot, by the mark on their instruction's first line. */
async function reviewsOn(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  botId: string,
): Promise<{ weekly?: Routine; nightly?: Routine; brief?: Routine }> {
  const list = await rpc(stack, "routines/list", { botId }, cookies, 60_000);
  const routines =
    isRecord(list) && Array.isArray(list.routines) ? (list.routines as Routine[]) : [];
  const marked = (mark: string) =>
    routines.find((routine) => routine.instruction.split("\n", 1)[0] === mark);
  return {
    weekly: marked(MARKS.weekly),
    nightly: marked(MARKS.nightly),
    brief: marked(MARKS.brief),
  };
}

/** The report of `kind` the spec Bot published, once it has. */
async function published(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  kind: string,
): Promise<Report> {
  let found: Report | undefined;
  await expect
    .poll(
      async () => {
        found = (await reportsState(stack, cookies)).reports.find(
          (report) => report.kind === kind && report.botId === testBotId,
        );
        return found !== undefined;
      },
      { timeout: 180_000, message: `the ${kind} is published` },
    )
    .toBe(true);
  if (!found) throw new Error(`No ${kind}.`);
  return found;
}

const picker = (page: Page) => selectNamed(page, "review-bot");
const saveChoice = (page: Page) => page.locator('button[data-action="save-review-bot"]');
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");

async function openReports(page: Page): Promise<void> {
  await page.goto("/company/reports");
  await expect(picker(page)).toBeVisible({ timeout: 60_000 });
}

test.beforeAll(async ({ stack, owner }) => {
  learnedBefore = existsSync(learned());
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Reviewer ${tag}`, hue: 140, role: "", soul: "" },
    cookies,
  );
  const token = await createInvitationToken(stack, cookies, PERSON);
  member = await signUp(stack, newCredentials(PERSON), token);
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const current = await policyNow(stack, cookies).catch(() => null);
  if (current && current.policy.reviewBot !== null)
    await rpc(
      stack,
      "company/setPolicy",
      { policy: { ...current.policy, reviewBot: null }, updatedAt: current.updatedAt },
      cookies,
      120_000,
    );
  // Archived goals leave the Bots' prompts, so the development Bots stop seeing this run's goal.
  for (const id of goalIds)
    await rpc(stack, "goals/archive", { id }, cookies).catch(() => undefined);
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
  if (!learnedBefore) rmSync(learned(), { recursive: true, force: true });
});

test("the superadmin picks who writes the reviews; Hermes holds both on that Bot, and a member cannot change it", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const before = await reportsState(stack, cookies);
  expect(before.reviewBot, "a company starts with nobody writing the reviews").toBeNull();

  await openReports(page);
  await expect(picker(page)).toHaveAttribute("data-value", "");
  await expect(saveChoice(page), "nothing to save before a choice").toHaveCount(0);
  if (before.reports.length === 0) {
    await expect(page.locator("#reports-empty")).toBeVisible();
    await capture("reports-empty", async (each) => {
      await openReports(each);
      await expect(each.locator("#reports-empty")).toBeVisible();
    });
  } else unreached(info, "reports-empty", "an earlier spec of this run published a report");
  if (before.scorecards.length === 0) {
    await capture("scorecard-empty", async (each) => {
      await each.goto(`/company/reports/scorecard/${Date.now()}`);
      await expect(each.locator("#scorecard-empty")).toBeVisible({ timeout: 60_000 });
    });
  } else unreached(info, "scorecard-empty", "an earlier spec of this run left a goal");

  // The choice is made in the list and saved on its button, reached by keyboard.
  await choose(page, picker(page), testBotId);
  await page.keyboard.press("Tab");
  await expect(saveChoice(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toast(page).last()).toBeVisible({ timeout: 60_000 });
  await expect(saveChoice(page), "the saved choice is the new start").toHaveCount(0, {
    timeout: 30_000,
  });
  expect((await reportsState(stack, cookies)).reviewBot).toBe(testBotId);

  // Hermes's cron holds both reviews on the Bot, results saved and not sent to the chat.
  const reviews = await reviewsOn(stack, cookies, testBotId);
  expect(reviews.weekly?.name).toBe("Weekly review");
  expect(reviews.weekly?.scheduleText).toBe("0 8 * * 1");
  expect(reviews.nightly?.name).toBe("Nightly review");
  expect(reviews.nightly?.scheduleText).toBe("30 23 * * *");
  expect(reviews.brief?.name).toBe("Morning brief");
  expect(reviews.brief?.scheduleText).toBe("0 8 * * *");
  for (const other of [fixtures.ada, fixtures.bora]) {
    const elsewhere = await reviewsOn(stack, cookies, other);
    expect(elsewhere, `no review on ${other}`).toEqual({ weekly: undefined, nightly: undefined });
  }
  // The Bot's Routines screen words both reviews in the page's language, not Hermes's English name.
  const reviewLink = (each: Page, routine: Routine | undefined) =>
    each.locator(`main a[href="/bots/${testBotId}/routines/${routine?.id ?? ""}"]`);
  await page.goto(`/bots/${testBotId}/routines`);
  await expect(reviewLink(page, reviews.weekly)).toBeVisible({ timeout: 60_000 });
  await capture("bot-reviews", async (each) => {
    await each.goto(`/bots/${testBotId}/routines`);
    await expect(reviewLink(each, reviews.nightly)).toBeVisible({ timeout: 60_000 });
    if ((await each.locator("html").getAttribute("lang"))?.startsWith("tr")) {
      await expect(reviewLink(each, reviews.weekly)).not.toHaveText("Weekly review");
      await expect(reviewLink(each, reviews.nightly)).not.toHaveText("Nightly review");
    }
  });
  await capture("reports-reviews", async (each) => {
    await openReports(each);
    await expect(picker(each)).toHaveAttribute("data-value", testBotId);
  });

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openReports(view);
    await expect(picker(view)).toHaveAttribute("data-value", testBotId);
    await expect(picker(view)).toBeDisabled();
    await expect(saveChoice(view)).toHaveCount(0);
  } finally {
    await context.close();
  }
  unreached(
    info,
    "reports-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
});

test("running the reviews publishes the nightly review after a skill is written, then the weekly one, live on the screen", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const { weekly, nightly } = await reviewsOn(stack, cookies, testBotId);
  if (!weekly || !nightly) throw new Error("The reviews are not on the Bot.");
  await openReports(page);

  await rpc(stack, "routines/runNow", { botId: testBotId, routineId: nightly.id }, cookies, 60_000);
  const night = await published(stack, cookies, "nightly_review");
  // The report reaches the open screen without a reload.
  await expect(page.locator(`a#report-${night.id}`)).toBeVisible({ timeout: 30_000 });
  // What the day taught is a skill of the Bot now, so its later sessions start with it.
  const skills = await rpc(stack, "abilities/skills", { botId: testBotId }, cookies, 60_000);
  expect(
    Array.isArray(skills) &&
      skills.some((skill) => isRecord(skill) && skill.name === "check-covers-first"),
    "the nightly review wrote the skill",
  ).toBe(true);
  // It went into the company's know-how, so a Bot that did not write it reads it too.
  expect(existsSync(join(learned(), "SKILL.md")), "the skill is in the working folder").toBe(true);
  const bora = await rpc(stack, "abilities/skills", { botId: fixtures.bora }, cookies, 60_000);
  expect(
    Array.isArray(bora) &&
      bora.some(
        (skill) =>
          isRecord(skill) && skill.name === "check-covers-first" && skill.origin === "company",
      ),
    "bora reads the skill as the company's know-how",
  ).toBe(true);

  await rpc(stack, "routines/runNow", { botId: testBotId, routineId: weekly.id }, cookies, 60_000);
  const week = await published(stack, cookies, "weekly_review");
  await expect(page.locator(`a#report-${week.id}`)).toBeVisible({ timeout: 30_000 });
  const rows = page.locator('main a[id^="report-"]');
  await expect(rows.first(), "the newest report first").toHaveAttribute("id", `report-${week.id}`);
  await capture("reports-list", async (each) => {
    await openReports(each);
    await expect(each.locator(`a#report-${week.id}`)).toBeVisible({ timeout: 60_000 });
  });

  // A report reads formatted as its Bot wrote it, with reading aloud in the Bot's voice.
  await page.locator(`a#report-${night.id}`).click();
  await expect(page).toHaveURL(new RegExp(`/company/reports/${night.id}$`));
  const body = page.locator("#report-body");
  await expect(body.locator('[role="heading"]').first()).toBeVisible({ timeout: 60_000 });
  await expect(body.locator("strong")).toHaveText("check-covers-first");
  await expect(body.locator('[data-voice="read-aloud"]')).toBeVisible();
  // It saves as Word where Hermes's document tools are, and offers their set-up to an owner elsewhere.
  await body.locator('[data-action="save-as"]').click();
  const saves = page.locator("[data-save-as]");
  await expect(saves.first()).toBeVisible();
  const word = page.locator('[data-save-as="docx"]');
  if (await word.count()) {
    const [saved] = await Promise.all([page.waitForEvent("download"), word.click()]);
    expect(saved.suggestedFilename()).toMatch(/\.docx$/);
  } else {
    await expect(page.locator('[data-save-as="set-up"]')).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await capture("report", async (each) => {
    await each.goto(`/company/reports/${night.id}`);
    await expect(each.locator('#report-body [role="heading"]').first()).toBeVisible({
      timeout: 60_000,
    });
  });

  unreached(
    info,
    "report-card",
    "the fake model's reviews name no card; the API and plugin tests store and read a report's card",
  );

  // The morning brief arrives as cards on the Hub: the brief, and a follow-up it found.
  const { brief } = await reviewsOn(stack, cookies, testBotId);
  if (!brief) throw new Error("The morning brief is not on the Bot.");
  await page.goto("/company");
  // The Hub leaves the cards out while there is none, so the page itself says when it is open.
  await expect(page.locator('main a[href="/company/decisions"]').first()).toBeVisible({
    timeout: 60_000,
  });
  await rpc(stack, "routines/runNow", { botId: testBotId, routineId: brief.id }, cookies, 60_000);
  const cards = page.locator("#hub-cards li[data-card]");
  await expect(cards.first(), "the brief first, live on the open Hub").toHaveAttribute(
    "data-kind",
    "brief",
    { timeout: 180_000 },
  );
  await expect(page.locator('#hub-cards li[data-kind="follow_up"]')).toHaveCount(1, {
    timeout: 30_000,
  });
  for (const id of await cards.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-card") ?? ""),
  ))
    await rpc(stack, "cards/done", { id }, cookies).catch(() => undefined);

  // A report that is not there says so.
  await page.goto("/company/reports/no-such-report");
  await expect(page.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
  await capture("report-missing", async (each) => {
    await each.goto("/company/reports/no-such-report");
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
  });
});

test("a week's scorecard comes from a goal's measurement and reads aloud", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const saved = await rpc(
    stack,
    "goals/save",
    { title: GOAL, target: 200, unit: "orders", sourceFile: SOURCE },
    cookies,
  );
  if (!isRecord(saved) || typeof saved.id !== "string") throw new Error("No goal id.");
  const goalId = saved.id;
  goalIds.push(goalId);

  // The Bot reads the value from the file and reports it, as it would on a routine.
  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
  const ask = `[[scenario: metric ${goalId}|50|${SOURCE}]]`;
  await composer(page).fill(ask);
  await composer(page).press("Enter");
  await expect(log(page).getByText(ask, { exact: true }).last()).toBeVisible({ timeout: 30_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, {
    timeout: 120_000,
  });

  let weekStart = 0;
  await expect
    .poll(
      async () => {
        const state = await reportsState(stack, cookies);
        weekStart = state.scorecards[0]?.weekStart ?? 0;
        return (state.scorecards[0]?.measured ?? 0) >= 1;
      },
      { timeout: 60_000, message: "this week's scorecard counts the measured goal" },
    )
    .toBe(true);

  // The newest week's scorecard stands at the top of the Reports page.
  await openReports(page);
  const line = page.locator(`#scorecard-line-${goalId}`);
  await expect(line).toBeVisible({ timeout: 60_000 });
  await expect(line).toContainText("50");
  await expect(line).toContainText("25");
  // The wide scorecard reads aloud from a white pill that names the voice.
  const scorecard = page.locator("main section").filter({ has: line });
  await expect(scorecard.locator('[data-voice="read-aloud"]')).toHaveText(/^Listen to \S/);
  await capture("scorecard", async (each) => {
    await each.goto(`/company/reports/scorecard/${weekStart}`);
    await expect(each.locator(`#scorecard-line-${goalId}`)).toBeVisible({ timeout: 60_000 });
  });

  // The Company section names the newest report on its Reports row.
  await page.goto("/company");
  await expect(page.locator("a#company-reports")).toBeVisible({ timeout: 60_000 });
  await page.locator("a#company-reports").click();
  await expect(page).toHaveURL(/\/company\/reports$/);
});

test("undoing the choice in the change log takes both reviews off the Bot", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const audit = await rpc(stack, "company/audit", { limit: 50 }, cookies);
  const entries = isRecord(audit) && Array.isArray(audit.entries) ? audit.entries : [];
  const choice = entries.find(
    (entry) =>
      isRecord(entry) &&
      entry.subject === "policy" &&
      Array.isArray(entry.fields) &&
      entry.fields.includes("reviewBot") &&
      entry.undone !== true,
  );
  if (!isRecord(choice) || typeof choice.id !== "string") throw new Error("No reviewBot change.");

  await page.goto("/settings/changes");
  const row = page.locator(`#change-${choice.id}`);
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.locator('button[data-action="undo"]').click();
  await expect(toast(page).last()).toBeVisible({ timeout: 60_000 });
  await expect
    .poll(async () => (await reportsState(stack, cookies)).reviewBot, { timeout: 60_000 })
    .toBeNull();
  expect(await reviewsOn(stack, cookies, testBotId)).toEqual({
    weekly: undefined,
    nightly: undefined,
    brief: undefined,
  });
});
