import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  Refused,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import {
  browserKeys,
  fakePushManager,
  forgetDevices,
  pushService,
  turnOnNotes,
} from "../../src/push.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Budgets (ADR-024) on the development Hermes with the fake model, which declares a price, so
// Hermes estimates every call at $0.04. A Bot this spec makes gets a tiny budget and is driven
// past it in its chat: people are told at the warning share and when it stops, a new message waits
// for it, its due routine and waiting card do not start, and letting it work again or raising the
// budget lifts the stop. A member asks the owner for a stopped Bot, whose answer comes by itself. The company budget is set only far above any spend: a company stop
// would write Hermes's stop into every Bot of the development home. Elements are found by id,
// name, value and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 420_000 });
// A push subscription needs the app's service worker; captures run without one.
test.use({ serviceWorkers: "allow" });

const tag = randomBytes(3).toString("hex");
const profileName = `purse-${tag}`;
let testBotId: string;
const hermesEnv = {
  ...process.env,
  HERMES_HOME: devHermesHome,
  HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
};
const cards: string[] = [];
const routines: string[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** A card on the development board; `parent` keeps it in todo, where no worker takes it. */
function makeCard(title: string, options: { assignee?: string; parent?: string } = {}): string {
  const made: unknown = JSON.parse(
    execFileSync(
      "hermes",
      [
        "kanban",
        "create",
        title,
        "--created-by",
        "novogent-e2e",
        ...(options.assignee ? ["--assignee", options.assignee] : []),
        ...(options.parent ? ["--parent", options.parent] : []),
        "--json",
      ],
      { env: hermesEnv, encoding: "utf8", timeout: 60_000 },
    ),
  );
  if (!isRecord(made) || typeof made.id !== "string") throw new Error("No card id from Hermes.");
  cards.push(made.id);
  return made.id;
}

function cardStatus(id: string): string {
  const shown: unknown = JSON.parse(
    execFileSync("hermes", ["kanban", "show", id, "--json"], {
      env: hermesEnv,
      encoding: "utf8",
      timeout: 60_000,
    }),
  );
  if (!isRecord(shown) || !isRecord(shown.task)) throw new Error(`Hermes shows no card ${id}.`);
  return String(shown.task.status);
}

interface BotSpend {
  spent: number;
  byModel: { model: string; spent: number }[];
  unpriced: { model: string; service: string }[];
  stoppedBy: string | null;
}

interface Budget {
  rules: { botId: string | null; team: string | null; limitCents: number; warnPercent: number }[];
  bots: (BotSpend & { botId: string; stopTeam: string | null })[];
  teams: { lead: string; name: string; bots: string[]; spent: number }[];
  warned: { botId: string | null; team: string | null }[];
  canEdit: boolean;
}

async function budgetNow(stack: StackUrls, cookies: readonly StateCookie[]): Promise<Budget> {
  const state = await rpc(stack, "budget/state", undefined, cookies);
  if (!isRecord(state) || !Array.isArray(state.rules) || !Array.isArray(state.bots))
    throw new Error("The budget answer has no rules or Bots.");
  return state as unknown as Budget;
}

const botSpend = (budget: Budget): BotSpend | undefined =>
  budget.bots.find((bot) => bot.botId === testBotId);

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const toast = (page: Page) => page.locator("[data-sonner-toast]");
// The budget editor: a sheet on a phone, the panel beside the table in the wide frame.
const editor = (page: Page) => page.locator("form[data-budget-editor]");
const botRow = (page: Page) => page.locator(`[id="budget-bot-${testBotId}"]`);
const companyRow = (page: Page) => page.locator("#budget-company");
/** The messages that wait for the stopped Bot. */
const held = (page: Page) => page.locator('[data-later-message][data-state="held"]');
const settled = (page: Page) =>
  expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });

async function openBudget(page: Page): Promise<void> {
  await page.goto("/company/budget");
  await expect(botRow(page)).toBeVisible({ timeout: 60_000 });
}

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

async function say(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
  // A stop that lands meanwhile keeps the message over the box instead.
  await expect(
    log(page)
      .getByText(text, { exact: true })
      .or(held(page).getByText(text, { exact: true }))
      .last(),
  ).toBeVisible({ timeout: 30_000 });
  await settled(page);
}

/**
 * Opens a row's budget in the editor, fills it and saves; on success the save button leaves, as
 * the sheet closes or the panel says what it saved.
 */
async function setBudget(page: Page, row: string, limit: string, warn: string): Promise<void> {
  await page.locator(`${row} [data-action="edit-budget"]`).click();
  await expect(editor(page)).toBeVisible();
  await editor(page).locator('input[name="limit"]').fill(limit);
  await editor(page).locator('input[name="warn"]').fill(warn);
  await editor(page).locator('button[type="submit"]').click();
  await expect(editor(page).locator('button[type="submit"]')).toHaveCount(0, { timeout: 30_000 });
}

/** In the wide frame the table shows the Bots or the teams; this turns it to the teams. */
async function showTeams(page: Page): Promise<void> {
  const teams = page.locator('[data-filter="teams"]');
  if (await teams.isVisible()) await teams.click();
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Purse ${tag}`, hue: 140, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const botId of [null, testBotId])
    await rpc(stack, "budget/set", { team: null, botId, limitCents: null }, cookies).catch(
      () => undefined,
    );
  for (const routineId of routines)
    await rpc(stack, "routines/remove", { botId: testBotId, routineId }, cookies).catch(
      () => undefined,
    );
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
  for (const card of cards)
    try {
      execFileSync("hermes", ["kanban", "archive", card], {
        env: hermesEnv,
        stdio: "ignore",
        timeout: 60_000,
      });
    } catch {
      // A card left on the development board is harmless; the next run makes its own.
    }
});

test("the owner sets the company budget and a Bot's, sees spend per Bot, and undoes a change in the log", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  await page.goto("/company");
  await page.locator("main a#company-budget").click();
  await expect(botRow(page)).toBeVisible({ timeout: 60_000 });
  await expect(companyRow(page).locator('[role="meter"]')).toHaveCount(0);
  await capture("budget", openBudget);

  // Last month, by keyboard: the smoke database starts this month, so none was kept.
  const thisMonth = page.locator('main input[type="radio"][value="now"]');
  await thisMonth.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('main input[type="radio"][value="last"]')).toBeChecked();
  await expect(page.locator("#budget-last")).toBeVisible();
  await expect(companyRow(page)).toHaveCount(0);
  await capture("budget-last-none", async (each) => {
    await openBudget(each);
    await each.locator('main input[type="radio"][value="last"]').check({ force: true });
    await expect(each.locator("#budget-last")).toBeVisible();
  });
  await page.keyboard.press("ArrowLeft");
  await expect(thisMonth).toBeChecked();
  await expect(companyRow(page)).toBeVisible();
  unreached(
    info,
    "budget-last-month",
    "a kept month needs readings from the month before, and the smoke database starts empty; the budget API test reads one",
  );

  // A limit that is not an amount says so and holds the save back.
  await companyRow(page).locator('[data-action="edit-budget"]').click();
  await editor(page).locator('input[name="limit"]').fill("lots");
  await expect(editor(page).locator('input[name="limit"]')).toHaveAttribute("aria-invalid", "true");
  await expect(editor(page).locator('button[type="submit"]')).toBeDisabled();
  await editor(page).locator('input[name="limit"]').fill("0");
  await expect(editor(page).locator('button[type="submit"]')).toBeDisabled();
  await capture("budget-sheet", async (each) => {
    await openBudget(each);
    await companyRow(each).locator('[data-action="edit-budget"]').click();
    await expect(editor(each).locator('input[name="limit"]')).toBeVisible();
  });

  // The company budget sits far above any spend of the development home, so it never stops it.
  await setBudget(page, "#budget-company", "50000", "80");
  await expect(page.locator("[data-budget-saved]")).toBeVisible();
  await expect(companyRow(page).locator('[role="meter"]')).toBeVisible();

  // Keyboard only: the Bot's change button, the fields, then Enter saves.
  await botRow(page).locator('[data-action="edit-budget"]').focus();
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeVisible();
  await editor(page).locator('input[name="limit"]').focus();
  await page.keyboard.type("0,30");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("50");
  await page.keyboard.press("Enter");
  await expect(editor(page).locator('button[type="submit"]')).toHaveCount(0, { timeout: 30_000 });
  await expect(botRow(page).locator('[role="meter"]')).toBeVisible();

  let budget = await budgetNow(stack, cookies);
  expect(budget.rules).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ botId: null, limitCents: 5_000_000, warnPercent: 80 }),
      expect.objectContaining({ botId: testBotId, limitCents: 30, warnPercent: 50 }),
    ]),
  );

  // A change shows in the change log, and its undo puts the budget before it back.
  await setBudget(page, `[id="budget-bot-${testBotId}"]`, "0.20", "50");
  await page.goto("/settings/changes");
  const latest = page
    .locator('main li[id^="change-"]')
    .filter({ hasText: `Purse ${tag}` })
    .first();
  await expect(latest).toBeVisible({ timeout: 60_000 });
  await latest.locator('[data-action="undo"]').click();
  await expect(toast(page).last()).toBeVisible();
  await expect
    .poll(async () => (await budgetNow(stack, cookies)).rules.find((r) => r.botId === testBotId))
    .toMatchObject({ limitCents: 30 });
  await rpc(
    stack,
    "budget/set",
    { team: null, botId: testBotId, limitCents: 20, warnPercent: 50 },
    cookies,
  );
  budget = await budgetNow(stack, cookies);
  expect(botSpend(budget)).toMatchObject({ spent: 0, stoppedBy: null });
});

test("the Bot is told about at its warning share and stopped at its limit, and its work waits", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const service = await pushService();
  const keys = browserKeys();
  try {
    await page.context().grantPermissions(["notifications"]);
    await fakePushManager(page, service.endpoint, keys.keys);
    await turnOnNotes(page);

    // A card of the Bot's that waits in todo under a parent, so only the stop moves it.
    const parent = makeCard(`Budget parent ${tag}`);
    const card = makeCard(`Budget card ${tag}`, { assignee: profileName, parent });
    expect(cardStatus(card)).toBe("todo");

    // Each turn costs Hermes's estimate; the server reads spend every 20 seconds. A pass stores
    // the reading before it applies the rules, so spend can show at the limit a moment before the
    // stop: the turn sent then is refused and costs nothing, and the stop is what arrives.
    await openChat(page);
    let spent = 0;
    let warned = false;
    for (let turn = 1; turn <= 10; turn += 1) {
      await say(page, `Turn ${turn} of the budget run ${tag}`);
      await expect
        .poll(
          async () => {
            const bot = botSpend(await budgetNow(stack, cookies));
            return (bot?.spent ?? 0) > spent || Boolean(bot?.stoppedBy);
          },
          { timeout: 45_000, message: "the server reads the turn's cost, or the stop" },
        )
        .toBe(true);
      const now = await budgetNow(stack, cookies);
      spent = botSpend(now)?.spent ?? 0;
      warned ||= now.warned.some((scope) => scope.botId === testBotId);
      if (botSpend(now)?.stoppedBy) break;
    }
    const stopped = await budgetNow(stack, cookies);
    expect(botSpend(stopped)?.stoppedBy, "the budget stopped the Bot").toBe("bot");
    expect(warned, "people were told at the warning share before the stop").toBe(true);
    expect(botSpend(stopped)?.byModel.map((row) => row.model)).toContain("novogent-fake-1");

    // A note at the warning share and one at the stop, both opening the Budget screen.
    const notes = () =>
      service.received
        .map((push) => keys.open(push.body))
        .filter(isRecord)
        .filter((opened) => opened.tag === `novogent-budget-${testBotId}`);
    await expect.poll(() => notes().length, { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
    expect(notes().at(-1)).toMatchObject({ href: "/company/budget" });
    expect(String(notes()[0]?.title)).toContain(`Purse ${tag}`);

    // The chat says why, and a new message waits over the box until the Bot works again.
    await expect(page.locator("#budget-note")).toBeVisible({ timeout: 30_000 });
    await composer(page).fill(`After the stop ${tag}`);
    await composer(page).press("Enter");
    await expect(held(page).filter({ hasText: `After the stop ${tag}` })).toBeVisible();
    await expect(
      page.locator('#budget-note [data-action="ask-owner"]'),
      "an owner ends the stop instead of asking for it",
    ).toHaveCount(0);
    await expect(page.locator("#budget-note a[href='/company/budget']")).toBeVisible();
    const replies = await log(page).locator("article").count();
    await page.waitForTimeout(3_000);
    expect(await log(page).locator("article").count(), "no reply to a message that waits").toBe(
      replies,
    );
    await capture("chat-budget-stopped", async (each) => {
      await openChat(each);
      await expect(each.locator("#budget-note")).toBeVisible({ timeout: 30_000 });
    });

    // The waiting card parked; a routine due every minute does not run while the Bot is stopped.
    await expect.poll(() => cardStatus(card), { timeout: 60_000 }).toBe("scheduled");
    const made = await rpc(
      stack,
      "routines/create",
      {
        botId: testBotId,
        name: `Budget check ${tag}`,
        when: { kind: "every", minutes: 1 },
        from: { kind: "own", instruction: "Say one word." },
      },
      cookies,
      120_000,
    );
    if (!isRecord(made) || typeof made.id !== "string") throw new Error("No routine id.");
    routines.push(made.id);
    await page.waitForTimeout(150_000);
    const runs = await rpc(
      stack,
      "routines/runs",
      { botId: testBotId, routineId: made.id },
      cookies,
    );
    expect(Array.isArray(runs) ? runs.length : -1, "no routine run while stopped").toBe(0);

    await openBudget(page);
    await expect(botRow(page)).toHaveAttribute("data-stopped", "bot");
    await capture("budget-stopped", async (each) => {
      await openBudget(each);
      await expect(botRow(each)).toHaveAttribute("data-stopped", "bot");
    });
    unreached(
      info,
      "budget-company-stopped",
      "a company budget's stop would stop every Bot of the development home; the API tests cover it",
    );
  } finally {
    await forgetDevices(stack, cookies);
    await service.close();
  }
});

test("a member reads the spend and the budgets but cannot change one or resume a Bot", async ({
  browser,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke budget member");
  const member = await signUp(stack, newCredentials("Smoke budget member"), token);
  const before = await budgetNow(stack, cookies);
  const attempts = [
    rpc(
      stack,
      "budget/set",
      { team: null, botId: testBotId, limitCents: 100_000, warnPercent: 80 },
      member,
    ),
    rpc(stack, "budget/resume", { botId: testBotId }, member),
  ];
  for (const attempt of attempts) {
    const refused = await attempt.then(
      () => null,
      (error: unknown) => error,
    );
    expect(refused instanceof Refused ? refused.status : refused).toBe(403);
  }
  expect((await budgetNow(stack, cookies)).rules).toEqual(before.rules);
  expect((await budgetNow(stack, member)).canEdit).toBe(false);

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openBudget(view);
    await expect(botRow(view)).toHaveAttribute("data-stopped", "bot");
    await expect(botRow(view).locator('[role="meter"]')).toBeVisible();
    await expect(
      view.locator("main [data-action]"),
      "a member is offered no budget change and no pause",
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
  unreached(
    info,
    "budget-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
});

test("letting the Bot work again or raising its budget lifts the stop, and its work goes on", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  await openBudget(page);
  await botRow(page).locator('[data-action="resume"]').click();
  await expect(toast(page).last()).toBeVisible();
  await expect(botRow(page)).not.toHaveAttribute("data-stopped", /./, { timeout: 30_000 });

  // The parked card goes back to ready (a worker may take it at once), and the routine runs.
  const card = cards.at(-1) ?? "";
  await expect.poll(() => cardStatus(card), { timeout: 60_000 }).not.toBe("scheduled");
  const routineId = routines.at(-1) ?? "";
  await expect
    .poll(
      async () => {
        const runs = await rpc(stack, "routines/runs", { botId: testBotId, routineId }, cookies);
        return Array.isArray(runs) && runs.some((run) => isRecord(run) && run.endedAt !== null);
      },
      { timeout: 180_000, message: "the routine runs once the Bot works again" },
    )
    .toBe(true);
  // Hermes interrupts a job removed as its turn ends, and that can refuse a later turn's first tool.
  await rpc(stack, "routines/remove", { botId: testBotId, routineId }, cookies);
  routines.pop();

  await openChat(page);
  await expect(page.locator("#budget-note")).toHaveCount(0);
  await expect(log(page).getByText(`After the stop ${tag}`, { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await expect(held(page)).toHaveCount(0);
  await settled(page);
  await say(page, `Back at work ${tag}`);
  await expect(log(page).locator("article").last()).toContainText("Fake reply");

  // A changed budget below the spend stops it again; one above lets it work.
  await rpc(
    stack,
    "budget/set",
    { team: null, botId: testBotId, limitCents: 21, warnPercent: 50 },
    cookies,
  );
  await expect
    .poll(async () => botSpend(await budgetNow(stack, cookies))?.stoppedBy, { timeout: 45_000 })
    .toBe("bot");
  await openBudget(page);
  await setBudget(page, `[id="budget-bot-${testBotId}"]`, "100", "80");
  await expect(botRow(page)).not.toHaveAttribute("data-stopped", /./, { timeout: 30_000 });
  expect(botSpend(await budgetNow(stack, cookies))?.stoppedBy).toBeNull();
});

test("a member's messages to a stopped Bot are answered in order once the owner lets it work", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const name = `Smoke asker ${tag}`;
  const member = await signUp(
    stack,
    newCredentials(name),
    await createInvitationToken(stack, cookies, name),
  );
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  const first = `First while stopped ${tag}`;
  const second = `Second while stopped ${tag}`;
  try {
    await rpc(
      stack,
      "budget/set",
      { team: null, botId: testBotId, limitCents: 21, warnPercent: 50 },
      cookies,
    );
    await expect
      .poll(async () => botSpend(await budgetNow(stack, cookies))?.stoppedBy, { timeout: 45_000 })
      .toBe("bot");
    const view = await context.newPage();
    await openChat(view);
    await expect(view.locator("#budget-note")).toBeVisible({ timeout: 30_000 });
    for (const text of [first, second]) {
      await composer(view).fill(text);
      await composer(view).press("Enter");
      await expect(held(view).filter({ hasText: text })).toBeVisible({ timeout: 30_000 });
    }
    await view.locator('#budget-note [data-action="ask-owner"]').click();
    await expect(view.locator("#budget-note [data-asked]")).toBeVisible({ timeout: 30_000 });
    await context.close();

    const plea = (each: Page) => each.locator(`[data-plea="${testBotId}"]`);
    await page.goto("/waiting");
    await expect(plea(page)).toHaveCount(1, { timeout: 60_000 });
    await expect(plea(page)).toContainText(name);
    await expect(plea(page).locator('[data-action="raise-limit"]')).toBeVisible();
    await capture("for-you-plea", async (each) => {
      await each.goto("/waiting");
      await expect(plea(each)).toBeVisible({ timeout: 60_000 });
    });
    await plea(page).locator('[data-action="let-work"]').click();
    await expect(plea(page)).toHaveCount(0, { timeout: 60_000 });

    // The member is away; both messages went and were answered, the first one first.
    await expect
      .poll(async () => JSON.stringify(await rpc(stack, "later/list", undefined, member)), {
        timeout: 120_000,
      })
      .not.toContain(`while stopped ${tag}`);
    const again = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: member, origins: [] },
    });
    try {
      const back = await again.newPage();
      await openChat(back);
      await expect(log(back).getByText(second, { exact: true })).toBeVisible({ timeout: 60_000 });
      await settled(back);
      const said = (await log(back).textContent()) ?? "";
      expect(said.indexOf(first)).toBeGreaterThanOrEqual(0);
      expect(said.indexOf(first)).toBeLessThan(said.indexOf(second));
      await expect(log(back).locator("article").last()).toContainText("Fake reply");
    } finally {
      await again.close();
    }
  } finally {
    await rpc(
      stack,
      "budget/set",
      { team: null, botId: testBotId, limitCents: 10_000, warnPercent: 80 },
      cookies,
    );
  }
});

test("a team budget from the organization chart stops the Bots under its lead until it is removed", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  // A person invited here leads the team, so no other Bot of the development home is in it.
  const lead = `Smoke team lead ${tag}`;
  await signUp(stack, newCredentials(lead), await createInvitationToken(stack, cookies, lead));
  const chart = (await rpc(stack, "organization/chart", undefined, cookies)) as {
    members: { key: string; name: string }[];
  };
  const leadKey = chart.members.find((member) => member.name === lead)?.key ?? "";
  expect(leadKey).toMatch(/^person:/);
  const teamRow = `#budget-team-${leadKey.replace(":", "-")}`;
  try {
    await rpc(stack, "organization/set", { key: `bot:${testBotId}`, reportsTo: leadKey }, cookies);
    // One turn, so the team has spent more than the cent its budget allows.
    await openChat(page);
    await say(page, `Team work ${tag}`);
    await expect
      .poll(async () => botSpend(await budgetNow(stack, cookies))?.spent ?? 0, { timeout: 45_000 })
      .toBeGreaterThan(0);
    expect(
      (await budgetNow(stack, cookies)).teams.find((team) => team.lead === leadKey)?.bots,
    ).toEqual([testBotId]);

    await openBudget(page);
    await showTeams(page);
    await expect(page.locator(teamRow)).toBeVisible();
    await setBudget(page, teamRow, "0.01", "50");
    await expect(botRow(page)).toHaveAttribute("data-stopped", "team", { timeout: 45_000 });
    await expect(page.locator(`${teamRow} [role="meter"]`)).toBeVisible();
    const stopped = botSpend(await budgetNow(stack, cookies));
    expect(stopped).toMatchObject({ stoppedBy: "team", stopTeam: leadKey });
    await capture("budget-team-stopped", async (each) => {
      await openBudget(each);
      await expect(each.locator(teamRow)).toBeVisible();
    });
    await openChat(page);
    await expect(page.locator("#budget-note")).toBeVisible({ timeout: 30_000 });

    // Removing the team budget in its editor lets the Bot work again.
    await openBudget(page);
    await showTeams(page);
    await page.locator(`${teamRow} [data-action="edit-budget"]`).click();
    await editor(page).locator('[data-action="remove-budget"]').click();
    await expect(editor(page).locator('[data-action="remove-budget"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(botRow(page)).not.toHaveAttribute("data-stopped", /./, { timeout: 45_000 });
  } finally {
    await rpc(stack, "budget/set", { botId: null, team: leadKey, limitCents: null }, cookies).catch(
      () => undefined,
    );
    await rpc(
      stack,
      "organization/set",
      { key: `bot:${testBotId}`, reportsTo: null },
      cookies,
    ).catch(() => undefined);
  }
});

test("a model Hermes bills at nothing is named as not counted, and no budget stops the Bot for it", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  // The fake model lists `novogent-fake-free` without a price, which Hermes reads as it reads a
  // subscription route: every call costs nothing.
  const options = await rpc(
    stack,
    "models/options",
    { botId: testBotId, refresh: true },
    cookies,
    120_000,
  );
  const groups = isRecord(options) && Array.isArray(options.groups) ? options.groups : [];
  const fake = groups.find((group) => isRecord(group) && group.service === "novogent-fake");
  const ids = isRecord(fake) && Array.isArray(fake.models) ? fake.models : [];
  expect(ids.map((model) => (isRecord(model) ? model.id : null))).toContain("novogent-fake-free");
  await rpc(
    stack,
    "models/set",
    { botId: testBotId, service: "novogent-fake", model: "novogent-fake-free" },
    cookies,
    120_000,
  );
  const before = botSpend(await budgetNow(stack, cookies));
  expect(before?.unpriced).toEqual([]);

  await openChat(page);
  await say(page, `On the house ${tag}`);
  await expect(log(page).locator("article").last()).toContainText("Fake reply");
  await expect
    .poll(async () => botSpend(await budgetNow(stack, cookies))?.unpriced, {
      timeout: 60_000,
      message: "the budget reads the free calls",
    })
    // Hermes bills every custom endpoint to `custom`, whatever the endpoint's own name.
    .toEqual([{ model: "novogent-fake-free", service: "custom" }]);
  const after = botSpend(await budgetNow(stack, cookies));
  expect([after?.spent, after?.stoppedBy]).toEqual([before?.spent, null]);

  await openBudget(page);
  await expect(page.locator(`[id="budget-unpriced-${testBotId}"]`)).toBeVisible();
  await expect(
    page.locator(`[id="budget-unpriced-${fixtures.ada}"], [id="budget-unpriced-${fixtures.bora}"]`),
  ).toHaveCount(0);
  await capture("budget-unpriced", openBudget);
  const openSheet = async (each: Page) => {
    await openBudget(each);
    await botRow(each).locator('[data-action="edit-budget"]').click();
    await expect(editor(each).locator('[data-unpriced="novogent-fake-free"]')).toBeVisible();
  };
  await openSheet(page);
  await capture("budget-unpriced-sheet", openSheet);
  unreached(
    info,
    "budget-plan-allowance",
    "only a service that reports a plan's usage windows (a subscription sign-in) shows what is left of the plan; the development Hermes has none",
  );
});
