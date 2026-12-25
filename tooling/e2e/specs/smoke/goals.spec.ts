import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// Goals and projects (ADR-024) on the development Hermes with the fake model. People set a goal
// and a project on the Goals screen; a Bot this spec makes finds them in its prompt, reports the
// goal's value with report_metric and hands work to a second spec Bot with assign_work, which puts
// a goal-mode card on Hermes's board with the goal and project in its body. A mention hands
// nothing over. Elements are found by id, name, value and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });
// Turkish, so the sheet reads "10.000" as ten thousand and the screen writes 4200 as "4.200".
test.use({ locale: "tr-TR" });

const tag = randomBytes(3).toString("hex");
let leadId: string;
let makerId: string;
const makerProfile = `maker-${tag}`;
const GOAL = `Revenue ${tag}`;
const PROJECT = `Store ${tag}`;
const SOURCE = `finance/revenue-${tag}.md`;
const hermesEnv = {
  ...process.env,
  HERMES_HOME: devHermesHome,
  HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
};
const cards: string[] = [];
const goalIds: string[] = [];
let groupId = "";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function archiveCard(id: string): void {
  try {
    execFileSync("hermes", ["kanban", "archive", id], {
      env: hermesEnv,
      stdio: "ignore",
      timeout: 60_000,
    });
  } catch {
    // A card left on the development board is harmless; the next run makes its own.
  }
}

/** A card as Hermes's own board keeps it, read from its database without writing to it. */
function boardCard(id: string): { assignee: string; goalMode: boolean; body: string } | null {
  const read = execFileSync(
    "python3",
    [
      "-I",
      "-c",
      [
        "import json, sqlite3, sys",
        "db = sqlite3.connect('file:' + sys.argv[1] + '?mode=ro', uri=True)",
        "row = db.execute('select assignee, goal_mode, body from tasks where id = ?', (sys.argv[2],)).fetchone()",
        "print(json.dumps(row))",
      ].join("\n"),
      join(devHermesHome, "kanban.db"),
      id,
    ],
    { encoding: "utf8", timeout: 30_000 },
  );
  const row: unknown = JSON.parse(read);
  if (!Array.isArray(row)) return null;
  return { assignee: String(row[0]), goalMode: row[1] === 1, body: String(row[2] ?? "") };
}

/** Every card on the board assigned to `bot`, by id. */
function cardsOf(bot: string): string[] {
  const listed: unknown = JSON.parse(
    execFileSync("hermes", ["kanban", "list", "--assignee", bot, "--json"], {
      env: hermesEnv,
      encoding: "utf8",
      timeout: 60_000,
    }),
  );
  const rows = Array.isArray(listed)
    ? listed
    : isRecord(listed) && Array.isArray(listed.tasks)
      ? listed.tasks
      : [];
  return rows.flatMap((row: unknown) =>
    isRecord(row) && typeof row.id === "string" ? [row.id] : [],
  );
}

interface Work {
  cardId: string;
  assignee: string;
  assignedBy: string;
  status: string | null;
}
interface GoalView {
  id: string;
  title: string;
  target: number;
  unit: string;
  sourceFile: string | null;
  kind: string | null;
  thisWeek: { value: number; sourceFile: string; by: { kind: string; id: string | null } } | null;
  projects: { id: string; title: string; work: Work[] }[];
}

async function goalNamed(
  stack: StackUrls,
  cookies: readonly StateCookie[],
): Promise<GoalView | undefined> {
  const state = await rpc(stack, "goals/state", undefined, cookies);
  const goals = isRecord(state) && Array.isArray(state.goals) ? (state.goals as GoalView[]) : [];
  return goals.find((goal) => goal.title === GOAL);
}

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const sheet = (page: Page) => page.locator("dialog[open]");
const settled = (page: Page) =>
  expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });

/** Opens the goals, or with `goalId` that goal: on a phone the goal is a page of its own. */
async function openGoals(page: Page, goalId?: string): Promise<void> {
  await page.goto(goalId ? `/company/goals?goal=${goalId}` : "/company/goals");
  // The list holds New goal in the bar above the page once a goal exists.
  await expect(
    goalId ? page.locator(`#goal-${goalId}`) : page.locator('[data-action="add-goal"]').first(),
  ).toBeVisible({ timeout: 60_000 });
}

async function say(page: Page, text: string): Promise<void> {
  const replies = log(page).locator("article");
  const before = await replies.count();
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(log(page).getByText(text, { exact: true }).last()).toBeVisible({ timeout: 30_000 });
  // The turn's own reply, ended: a message sent while a turn closes is refused as not taken.
  await expect.poll(() => replies.count(), { timeout: 120_000 }).toBeGreaterThan(before);
  await settled(page);
  await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  leadId = await createBot(
    stack,
    { profileName: `lead-${tag}`, name: `Lead ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  makerId = await createBot(
    stack,
    { profileName: makerProfile, name: `Maker ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const card of cards) archiveCard(card);
  if (groupId) await rpc(stack, "groups/remove", { groupId }, cookies).catch(() => undefined);
  // Archived goals leave the Bots' prompts, so the development Bots stop seeing this run's goals.
  for (const id of goalIds)
    await rpc(stack, "goals/archive", { id }, cookies).catch(() => undefined);
  for (const botId of [leadId, makerId])
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
});

test("people set a goal and its project on the Goals screen, by keyboard too, and undo a change in the log", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  await page.goto("/company");
  await page.locator("main a#company-goals").click();
  await expect(page.locator("#goals-empty")).toBeVisible({ timeout: 60_000 });
  await capture("goals-empty", async (each) => {
    await openGoals(each);
    await expect(each.locator("#goals-empty")).toBeVisible();
  });

  // A target that is not a number, or a file outside the working folder, holds the save back.
  await page.locator('main [data-action="add-goal"]').click();
  await expect(sheet(page)).toBeVisible();
  const field = (name: string) => sheet(page).locator(`input[name="${name}"]`);
  await field("title").fill(GOAL);
  await field("target").fill("on bin");
  await field("unit").fill("USD");
  await expect(field("target")).toHaveAttribute("aria-invalid", "true");
  await expect(sheet(page).locator('button[type="submit"]')).toBeDisabled();
  await field("source").fill("/etc/passwd");
  await expect(field("source")).toHaveAttribute("aria-invalid", "true");
  await capture("goal-sheet", async (each) => {
    await openGoals(each);
    await each.locator('main [data-action="add-goal"]').first().click();
    await expect(sheet(each).locator('input[name="title"]')).toBeVisible();
  });

  // Keyboard only, in Turkish notation: "10.000" is ten thousand.
  await field("target").fill("");
  await field("target").focus();
  await page.keyboard.type("10.000");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(SOURCE);
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(toast(page).last()).toBeVisible();

  let goal = await goalNamed(stack, cookies);
  expect(goal).toMatchObject({ target: 10_000, unit: "USD", sourceFile: SOURCE, thisWeek: null });
  if (!goal) throw new Error("The goal was not saved.");
  goalIds.push(goal.id);
  const card = page.locator(`#goal-${goal.id}`);
  await expect(card).toBeVisible();

  await card.locator('[data-action="add-project"]').click();
  await sheet(page).locator('input[name="project"]').fill(PROJECT);
  await sheet(page).locator('input[name="project"]').press("Enter");
  await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
  goal = await goalNamed(stack, cookies);
  const project = goal?.projects.find((item) => item.title === PROJECT);
  if (!project) throw new Error("The project was not saved.");
  await expect(page.locator(`#project-${project.id}`)).toBeVisible();
  const goalId = goal?.id ?? "";
  await capture("goals", async (each) => {
    await openGoals(each);
    await expect(each.locator(`[data-goal="${goalId}"]`)).toBeVisible();
  });
  await capture("goal-open", async (each) => {
    await openGoals(each, goalId);
    await expect(each.locator(`#project-${project.id}`)).toBeVisible();
  });

  // Which way is better: the sheet reads it back before saving, and the goal shows it.
  await page.locator('[data-action="edit-goal"]').first().click();
  await sheet(page).locator('[data-action="goal-kind"]').click();
  await page.getByRole("option").nth(1).click();
  await expect(sheet(page).locator("[data-goal-reads]")).toContainText("10.000 USD");
  await sheet(page).locator('button[type="submit"]').click();
  await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
  await expect
    .poll(async () => (await goalNamed(stack, cookies))?.kind, { timeout: 30_000 })
    .toBe("atLeast");
  await expect(card.locator('[data-goal-state="none"]')).toBeVisible();

  // Removing the project shows in the change log, and its undo brings the project back.
  await page.locator(`#project-${project.id} [data-action="project-menu"]`).click();
  await page.locator('[role="menu"] [data-action="remove-project"]').click();
  await expect(page.locator(`#project-${project.id}`)).toHaveCount(0, { timeout: 30_000 });
  await page.goto("/settings/changes");
  const latest = page.locator('main li[id^="change-"]').filter({ hasText: PROJECT }).first();
  await expect(latest).toBeVisible({ timeout: 60_000 });
  await latest.locator('[data-action="undo"]').click();
  await expect(toast(page).last()).toBeVisible();
  await expect
    .poll(async () => (await goalNamed(stack, cookies))?.projects.map((item) => item.id))
    .toEqual([project.id]);
  expect(goalId).toBe(goal?.id);
});

test("a Bot reads the goal in its prompt, reports its value and hands work to another Bot; a mention hands nothing", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const goal = await goalNamed(stack, cookies);
  const project = goal?.projects.find((item) => item.title === PROJECT);
  if (!goal || !project) throw new Error("The first test's goal and project are missing.");

  await page.goto(`/bots/${leadId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });

  // The goals section of the Bot's prompt names the goal by id beside its file, which only that
  // line holds; a prompt without it gets "Nothing I was given mentions ...", without the id.
  await say(page, `[[scenario: recall revenue-${tag}]]`);
  await expect(log(page).getByText(goal.id, { exact: false }).last()).toBeVisible();

  await say(page, `[[scenario: metric ${goal.id}|4200|${SOURCE}]]`);
  await expect
    .poll(async () => (await goalNamed(stack, cookies))?.thisWeek, { timeout: 30_000 })
    .toMatchObject({ value: 4_200, sourceFile: SOURCE, by: { kind: "bot", id: leadId } });
  // A goal the company does not have is refused with the goals it does have.
  await say(page, `[[scenario: metric goal-ffffff|1|${SOURCE}]]`);
  await expect(log(page).getByText(goal.id, { exact: false }).last()).toBeVisible();

  const before = cardsOf(makerProfile);
  await say(page, `[[scenario: hand-off ${makerId}|Write the pages ${tag}|${project.id}]]`);
  let work: Work | undefined;
  await expect
    .poll(
      async () => {
        work = (await goalNamed(stack, cookies))?.projects.find((item) => item.id === project.id)
          ?.work[0];
        return work?.assignee;
      },
      { timeout: 30_000, intervals: [250, 500] },
    )
    .toBe(makerId);
  if (!work) throw new Error("No work was linked to the project.");
  cards.push(work.cardId);
  const onBoard = boardCard(work.cardId);
  // The card would wake the maker's worker; it has done its part once read.
  archiveCard(work.cardId);
  expect(onBoard).toMatchObject({ assignee: makerProfile, goalMode: true });
  expect(onBoard?.body).toContain(`serves the company goal "${GOAL}"`);
  expect(onBoard?.body).toContain(`part of the project "${PROJECT}"`);
  expect(work.assignedBy).toBe(leadId);

  // The goal shows in the tray over the composer of both Bots' chats.
  const goalsChip = (each: Page) => each.locator('[data-chat-tray] [data-tray-part="goals"]');
  await page.goto(`/bots/${leadId}`);
  await goalsChip(page).click({ timeout: 60_000 });
  await expect(page.locator(`[data-chat-tray] [data-goal="${goal.id}"]`)).toContainText(GOAL);
  await capture("chat-tray-goals", async (each) => {
    await each.goto(`/bots/${makerId}`);
    await goalsChip(each).click({ timeout: 60_000 });
    await expect(each.locator(`[data-chat-tray] [data-goal="${goal.id}"]`)).toBeVisible();
  });

  // Naming the maker in a group the two Bots share makes it answer there, and hands it nothing.
  const group = await rpc(
    stack,
    "groups/create",
    { name: `Desk ${tag}`, botIds: [leadId, makerId] },
    cookies,
  );
  groupId = isRecord(group) && typeof group.id === "string" ? group.id : "";
  const info = await rpc(stack, "groups/get", { groupId }, cookies);
  const handle =
    isRecord(info) && Array.isArray(info.members)
      ? (info.members as { botId: string; handle: string }[]).find((each) => each.botId === makerId)
          ?.handle
      : undefined;
  if (!handle) throw new Error("The group has no handle for the maker.");
  await rpc(
    stack,
    "groups/send",
    {
      groupId,
      id: randomBytes(8).toString("hex"),
      text: `@${handle} please write the about page ${tag}`,
    },
    cookies,
  );
  await expect
    .poll(
      async () => {
        const history = await rpc(stack, "groups/history", { groupId }, cookies);
        const items = isRecord(history) && Array.isArray(history.items) ? history.items : [];
        return items.some(
          (item: unknown) => isRecord(item) && item.kind === "reply" && item.botId === makerId,
        );
      },
      { timeout: 120_000, intervals: [1_000] },
    )
    .toBe(true);
  await rpc(stack, "groups/stop", { groupId }, cookies).catch(() => undefined);
  expect(cardsOf(makerProfile).filter((id) => !before.includes(id))).toEqual([]);

  await openGoals(page, goal.id);
  const shown = page.locator(`#goal-${goal.id}`);
  await expect(shown.locator(`#work-${work.cardId}`)).toBeVisible();
  await expect(shown.locator("[data-goal-value]")).toContainText("4.200");
  // 4,200 of at least 10,000 is behind, until a person says otherwise with a note.
  await expect(shown.locator('[data-goal-state="behind"]')).toBeVisible();
  await shown.locator('[data-action="mark-goal"]').click();
  await sheet(page).locator('input[value="atRisk"]').check({ force: true });
  await sheet(page).locator('textarea[name="note"]').fill(`Order due ${tag}`);
  await sheet(page).locator('button[type="submit"]').click();
  await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(shown.locator('[data-goal-state="atRisk"]')).toBeVisible();
  await expect(shown.locator("[data-goal-hand]")).toContainText(`Order due ${tag}`);
  await capture("goals-progress", async (each) => {
    await openGoals(each, goal.id);
    await expect(each.locator(`#work-${work?.cardId}`)).toBeVisible();
  });
});

test("a member sets goals and projects too, and reads the same screen", async ({
  browser,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke goals member");
  const member = await signUp(stack, newCredentials("Smoke goals member"), token);
  const goal = await goalNamed(stack, member);
  if (!goal) throw new Error("A member does not see the goal.");
  const saved = await rpc(
    stack,
    "goals/saveProject",
    { goalId: goal.id, title: `Member project ${tag}` },
    member,
  );
  expect(isRecord(saved) && typeof saved.id === "string").toBe(true);

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openGoals(view, goal.id);
    await expect(view.locator(`#goal-${goal.id}`)).toContainText(`Member project ${tag}`);
  } finally {
    await context.close();
  }
  unreached(
    info,
    "goals-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
  unreached(
    info,
    "goals-board-unread",
    "the stack always reaches the development Hermes's board; the fixtures cover a board that cannot be read",
  );
});
