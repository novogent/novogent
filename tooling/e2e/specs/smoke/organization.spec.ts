import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  MISSING_BOT_ID,
  newCredentials,
  Refused,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The organization chart (ADR-024) on the development Hermes. People and Bots stand in one chart
// with their titles and reporting lines; the superadmin sets a person's title and anyone's line in
// a sheet, by keyboard too, a line that would close a loop is not offered and is refused, a Bot's
// title stays its description, and each change is undone from the change log. A member opens
// over the chart in the wide frame and in a sheet on a phone, which hold the owner's Change and
// Hand over team. A Bot writes what it keeps with Novogent's plugin tool update_directory; the
// chart and the directory every Bot's sessions read follow, the superadmin edits the entry and the
// change log undoes it. A team is handed to another lead and undone as one change. A member reads
// the chart and cannot change it. Elements are found by id, name, value and data attributes, never
// by translated text.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `clerk-${tag}`;
let clerkId: string;
const PERSON = `Smoke org ${tag}`;
const TITLE = `Head of sales ${tag}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

interface Member {
  key: string;
  kind: "person" | "bot";
  ref: string;
  name: string;
  title: string | null;
  reportsTo: string | null;
  keeps: string | null;
  superadmin: boolean;
}

/** The directory the plugin reads into every Bot's new sessions; empty while nobody keeps anything. */
const directory = () => {
  try {
    return readFileSync(join(devHermesHome, "novogent", "directory.md"), "utf8");
  } catch {
    return "";
  }
};

let member: StateCookie[] = [];

async function chart(stack: StackUrls, cookies: readonly StateCookie[]): Promise<Member[]> {
  const read = await rpc(stack, "organization/chart", undefined, cookies);
  return isRecord(read) && Array.isArray(read.members) ? (read.members as Member[]) : [];
}

const ALL = { message: true, share: true, assign: true, manage: true };
type Rights = Record<keyof typeof ALL, boolean>;

/** Who may do what with which Bot, and which Bot may write to which, as the server keeps it. */
async function accessOf(stack: StackUrls, cookies: readonly StateCookie[]) {
  const { grants, links, readers } = (await rpc(stack, "botAccess/state", undefined, cookies)) as {
    grants: { userId: string; botId: string; rights: Rights }[];
    readers: { userId: string; botId: string }[];
    links: { from: string; to: string }[];
  };
  return {
    rights: (userId: string, botId: string) => {
      const held = grants.find((each) => each.userId === userId && each.botId === botId)?.rights;
      return Object.entries(held ?? {}).flatMap(([right, on]) => (on ? [right] : []));
    },
    reads: (userId: string, botId: string) =>
      readers.some((each) => each.userId === userId && each.botId === botId),
    linked: (from: string, to: string) =>
      links.some((each) => each.from === from && each.to === to),
  };
}

async function find(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  match: (each: Member) => boolean,
): Promise<Member> {
  const found = (await chart(stack, cookies)).find(match);
  if (!found) throw new Error("The chart lacks a member this spec expects.");
  return found;
}

const row = (page: Page, key: string) => page.locator(`[data-member="${key}"]`);
/**
 * A manager choice's radio; it is visually hidden inside its label, which takes the click. The
 * sheet's form holds the manager choices; a lead's hand-over choices sit outside it.
 */
const radio = (page: Page, value: string) =>
  sheet(page).locator(`form input[type="radio"][value="${value}"]`);
const choice = (page: Page, value: string) =>
  sheet(page).locator("form label", {
    has: page.locator(`input[type="radio"][value="${value}"]`),
  });
const sheet = (page: Page) => page.locator("dialog[open]");
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const detail = (page: Page, key: string) => page.locator(`[data-member-detail="${key}"]`);

/** Opens a member: in the panel over the chart in the wide frame, in a sheet on a phone. */
async function open(page: Page, key: string): Promise<void> {
  await row(page, key).click();
  await expect(detail(page, key)).toBeVisible();
}

/** Opens the owner's sheet that sets a member's title, keeps and line. */
async function change(page: Page, key: string): Promise<void> {
  await open(page, key);
  await detail(page, key).locator('[data-action="change-member"]').click();
  await expect(sheet(page).locator("form")).toBeVisible();
}

async function openChart(page: Page): Promise<void> {
  await page.goto("/company/organization");
  await expect(page.locator("#organization-chart")).toBeVisible({ timeout: 60_000 });
}

async function refusal(call: Promise<unknown>): Promise<[number, string | undefined]> {
  try {
    await call;
  } catch (error) {
    if (error instanceof Refused) return [error.status, error.code];
    throw error;
  }
  return [200, undefined];
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  clerkId = await createBot(
    stack,
    {
      profileName,
      name: `Clerk ${tag}`,
      hue: 140,
      role: "Keeps the books",
      soul: "",
    },
    cookies,
  );
  const token = await createInvitationToken(stack, cookies, PERSON, []);
  member = await signUp(stack, newCredentials(PERSON), token);
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  // Deleting the clerk writes the directory again without it.
  await rpc(stack, "botAdmin/delete", { botId: clerkId }, cookies, 300_000).catch(() => undefined);
});

test("the superadmin sets a title and a reporting line in the chart, by keyboard too; a loop is not offered", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const self = await find(stack, cookies, (each) => each.kind === "person" && each.superadmin);
  const person = await find(stack, cookies, (each) => each.name === PERSON);
  const clerk = await find(stack, cookies, (each) => each.key === `bot:${clerkId}`);
  expect(clerk.title).toBe("Keeps the books");
  expect(person).toMatchObject({ kind: "person", title: null, reportsTo: null });

  await page.goto("/company");
  await page.locator("main a#company-organization").click();
  await expect(page.locator("#organization-chart")).toBeVisible({ timeout: 60_000 });
  await expect(row(page, clerk.key)).toContainText("Keeps the books");

  // The person's title and line: the title by typing, the manager by the arrow keys.
  await change(page, person.key);
  await sheet(page).locator('input[name="title"]').fill(TITLE);
  await expect(sheet(page).locator('input[type="radio"]').first()).toHaveAttribute("value", "");
  await expect(radio(page, "")).toBeChecked();
  await radio(page, self.key).focus();
  await page.keyboard.press("Space");
  await expect(radio(page, self.key)).toBeChecked();
  await sheet(page).locator('input[name="title"]').press("Enter");
  await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(toast(page).last()).toBeVisible();
  await expect(row(page, person.key)).toHaveAttribute("data-reports-to", self.key);
  await expect(row(page, person.key)).toContainText(TITLE);
  expect(await find(stack, cookies, (each) => each.key === person.key)).toMatchObject({
    title: TITLE,
    reportsTo: self.key,
  });

  // The clerk reports to the person; the person's sheet then does not offer the clerk.
  await change(page, clerk.key);
  await expect(sheet(page).locator('input[name="title"]')).toHaveCount(0);
  await choice(page, person.key).click();
  await expect(radio(page, person.key)).toBeChecked();
  await sheet(page).locator('button[type="submit"]').click();
  await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(row(page, clerk.key)).toHaveAttribute("data-reports-to", person.key);
  await change(page, person.key);
  await expect(choice(page, self.key)).toBeVisible();
  await expect(radio(page, clerk.key)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);

  await capture("organization", async (each) => {
    await openChart(each);
    await expect(row(each, clerk.key)).toBeVisible();
  });
  await capture("organization-sheet", async (each) => {
    await openChart(each);
    await change(each, person.key);
    await expect(sheet(each).locator('input[name="title"]')).toBeVisible();
  });
});

test("a loop and a Bot's title are refused, and the chart's recent changes undo a line", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const person = await find(stack, cookies, (each) => each.name === PERSON);
  const clerkKey = `bot:${clerkId}`;

  expect(
    await refusal(
      rpc(stack, "organization/set", { key: person.key, reportsTo: clerkKey }, cookies),
    ),
  ).toEqual([409, "CYCLE"]);
  expect(
    await refusal(
      rpc(
        stack,
        "organization/set",
        { key: clerkKey, title: "Chief", reportsTo: person.key },
        cookies,
      ),
    ),
  ).toEqual([422, "BOT_TITLE"]);
  expect(
    await refusal(
      rpc(stack, "organization/set", { key: `bot:${MISSING_BOT_ID}`, reportsTo: null }, cookies),
    ),
  ).toEqual([404, "NOT_FOUND"]);
  expect(
    await refusal(
      rpc(
        stack,
        "organization/set",
        { key: person.key, reportsTo: null, keeps: "The office keys" },
        cookies,
      ),
    ),
  ).toEqual([422, "KEEPS_FOR_BOTS"]);

  // The chart's latest change is the clerk's line, first in the page's recent changes; undoing it
  // there puts the clerk back at the top.
  await openChart(page);
  const latest = page.locator('[data-recent-changes="organization-changes"] li').first();
  await expect(latest).toContainText(`Clerk ${tag}`, { timeout: 60_000 });
  await latest.locator('[data-action="undo"]').click();
  await expect(toast(page).last()).toBeVisible();
  await expect
    .poll(async () => (await find(stack, cookies, (each) => each.key === clerkKey)).reportsTo)
    .toBeNull();
});

test("a Bot says what it keeps, every Bot's directory follows, and the owner's edit undoes", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const clerkKey = `bot:${clerkId}`;
  const ledger = `The ledger ${tag}`;
  await rpc(
    stack,
    "bots/send",
    { botId: clerkId, text: `[[scenario: keep ${ledger}|The supplier contacts]]` },
    cookies,
  );
  await expect
    .poll(async () => (await find(stack, cookies, (each) => each.key === clerkKey)).keeps, {
      timeout: 120_000,
    })
    .toBe(`${ledger}\nThe supplier contacts`);
  await expect
    .poll(directory, { timeout: 30_000 })
    .toContain(`(@${clerkId}), Keeps the books. Keeps: ${ledger}; The supplier contacts`);

  await openChart(page);
  await open(page, clerkKey);
  await expect(detail(page, clerkKey).locator("[data-keeps]")).toContainText(ledger);
  await capture("organization-keeps", async (each) => {
    await openChart(each);
    await open(each, clerkKey);
    await expect(detail(each, clerkKey).locator("[data-keeps]")).toBeVisible({ timeout: 60_000 });
  });

  // The owner rewrites it in the clerk's sheet; the directory follows.
  const book = `The brand book ${tag}`;
  await change(page, clerkKey);
  await expect(sheet(page).locator('textarea[name="keeps"]')).toHaveValue(
    `${ledger}\nThe supplier contacts`,
  );
  await sheet(page).locator('textarea[name="keeps"]').fill(book);
  await sheet(page).locator('button[type="submit"]').click();
  await expect(detail(page, clerkKey).locator("[data-keeps]")).toContainText(book, {
    timeout: 30_000,
  });
  await expect.poll(directory, { timeout: 30_000 }).toContain(`Keeps: ${book}`);

  // Undoing the owner's edit brings back what the clerk wrote.
  await page.goto("/settings/changes");
  const latest = page.locator('main li[id^="change-"]').filter({ hasText: book }).first();
  await expect(latest).toBeVisible({ timeout: 60_000 });
  await latest.locator('[data-action="undo"]').click();
  await expect
    .poll(async () => (await find(stack, cookies, (each) => each.key === clerkKey)).keeps, {
      timeout: 30_000,
    })
    .toBe(`${ledger}\nThe supplier contacts`);
  await expect.poll(directory, { timeout: 30_000 }).toContain(`Keeps: ${ledger}`);
});

test("the superadmin hands a team to a Bot, and the change log shows and undoes it as one change", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const self = await find(stack, cookies, (each) => each.kind === "person" && each.superadmin);
  const person = await find(stack, cookies, (each) => each.name === PERSON);
  const ada = await find(stack, cookies, (each) => each.key === `bot:${fixtures.ada}`);
  const clerkKey = `bot:${clerkId}`;
  expect(person.reportsTo).toBe(self.key);
  await rpc(stack, "organization/set", { key: clerkKey, reportsTo: person.key }, cookies);

  try {
    // The person leads the clerk; Ada takes the team and the person's place under the owner.
    await openChart(page);
    await open(page, person.key);
    await detail(page, person.key).locator('[data-action="hand-over-team"]').click();
    const section = sheet(page).locator(`[data-hand-over="${person.key}"]`);
    await expect(section).toBeVisible();
    await expect(sheet(page).locator('[data-action="hand-over"]')).toBeDisabled();
    await section
      .locator("label", { has: page.locator(`input[type="radio"][value="bot:${fixtures.ada}"]`) })
      .click();
    await sheet(page).locator('[data-action="hand-over"]').click();
    await expect(sheet(page)).toHaveCount(0, { timeout: 30_000 });
    await expect(toast(page).last()).toBeVisible();
    expect((await find(stack, cookies, (each) => each.key === clerkKey)).reportsTo).toBe(
      `bot:${fixtures.ada}`,
    );
    expect(
      (await find(stack, cookies, (each) => each.key === `bot:${fixtures.ada}`)).reportsTo,
    ).toBe(self.key);
    await expect(row(page, clerkKey)).toHaveAttribute("data-reports-to", `bot:${fixtures.ada}`);

    // The log shows the hand-over, not its parts, and undoing it puts both lines back.
    await page.goto("/settings/changes");
    const latest = page.locator('main li[id^="change-"]').first();
    await expect(latest).toContainText(PERSON, { timeout: 60_000 });
    await expect(latest).not.toContainText(`Clerk ${tag}`);
    await latest.locator('[data-action="undo"]').click();
    await expect(toast(page).last()).toBeVisible();
    await expect
      .poll(async () => (await find(stack, cookies, (each) => each.key === clerkKey)).reportsTo, {
        timeout: 30_000,
      })
      .toBe(person.key);
    expect(
      (await find(stack, cookies, (each) => each.key === `bot:${fixtures.ada}`)).reportsTo,
    ).toBe(ada.reportsTo);
  } finally {
    await rpc(stack, "organization/set", { key: clerkKey, reportsTo: null }, cookies);
  }
});

test("the owner gives people Bots and links Bots from either end, and a member changes neither", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const self = await find(stack, cookies, (each) => each.kind === "person" && each.superadmin);
  const person = await find(stack, cookies, (each) => each.name === PERSON);
  const clerkKey = `bot:${clerkId}`;
  const adaKey = `bot:${fixtures.ada}`;
  const lineBefore = (await find(stack, cookies, (each) => each.key === clerkKey)).reportsTo;
  const before = await accessOf(stack, cookies);
  const pair = (key: string) => sheet(page).locator(`[data-access-pair="${key}"]`);
  const openAccess = async (key: string) => {
    await open(page, key);
    await detail(page, key).locator('[data-action="member-access"]').click();
    await expect(sheet(page).locator(`[data-access-sheet="${key}"]`)).toBeVisible();
  };
  const switches = (key: string) => pair(key).getByRole("switch");

  // From the person: the clerk to talk with and give work, and Ada to talk with.
  await openChart(page);
  await openAccess(person.key);
  for (const [key, rights] of [
    [clerkKey, [0, 2]],
    [adaKey, [0]],
  ] as const) {
    await pair(key).locator("button[aria-expanded]").click();
    for (const right of rights) {
      await switches(key).nth(right).click();
      await expect(switches(key).nth(right)).toBeChecked();
      await expect(switches(key).nth(right)).not.toHaveAttribute("aria-busy", "true");
    }
  }
  const given = await accessOf(stack, cookies);
  expect(given.rights(person.ref, clerkId)).toEqual(["message", "assign"]);
  expect(given.rights(person.ref, fixtures.ada)).toEqual(["message"]);
  await page.keyboard.press("Escape");

  // The same after a reload from the Bot's end, where the owner talks with the clerk too, and one
  // direction of the link between the two Bots is switched while the other stays.
  await page.reload();
  await openAccess(clerkKey);
  await pair(person.key).locator("button[aria-expanded]").click();
  await expect(switches(person.key).nth(0)).toBeChecked();
  await expect(switches(person.key).nth(1)).not.toBeChecked();
  const reading = pair(person.key).locator("[data-reading]").getByRole("switch");
  await expect(reading, "nobody reads a Bot's messaging conversations unasked").not.toBeChecked();
  await reading.click();
  await expect
    .poll(async () => (await accessOf(stack, cookies)).reads(person.ref, clerkId))
    .toBe(true);
  await expect(pair(self.key)).toBeVisible();
  const way = (which: "to" | "from") =>
    sheet(page)
      .locator(`[data-links="${which}"] li`)
      .filter({ hasText: "Ada" })
      .getByRole("switch");
  const wrote = before.linked(clerkId, fixtures.ada);
  const heard = before.linked(fixtures.ada, clerkId);
  await way("to").click();
  await expect
    .poll(async () => (await accessOf(stack, cookies)).linked(clerkId, fixtures.ada))
    .toBe(!wrote);
  expect((await accessOf(stack, cookies)).linked(fixtures.ada, clerkId)).toBe(heard);
  expect((await find(stack, cookies, (each) => each.key === clerkKey)).reportsTo).toBe(lineBefore);
  await page.keyboard.press("Escape");

  await capture("organization-access", async (each) => {
    await openChart(each);
    await each.locator("#organization-access").scrollIntoViewIfNeeded();
    await expect(each.locator(`[id="access-${person.key}"]`)).toContainText(`Clerk ${tag}`);
  });
  await capture("organization-access-sheet", async (each) => {
    await openChart(each);
    await open(each, clerkKey);
    await detail(each, clerkKey).locator('[data-action="member-access"]').click();
    const pairs = each.locator(`dialog[open] [data-access-pair="${person.key}"]`);
    await pairs.locator("button[aria-expanded]").click();
    await expect(pairs.getByRole("switch")).toHaveCount(5);
  });

  // The member sees exactly these two Bots and changes no access; a stale edit is refused.
  const seen = (await chart(stack, member)).filter((each) => each.kind === "bot");
  expect(seen.map((each) => each.ref).sort()).toEqual([clerkId, fixtures.ada].sort());
  const grant = { userId: person.ref, botId: clerkId, rights: ALL, expected: ALL };
  expect(await refusal(rpc(stack, "botAccess/set", grant, member))).toEqual([403, "FORBIDDEN"]);
  expect(await refusal(rpc(stack, "botAccess/set", grant, cookies))).toEqual([409, "CONFLICT"]);

  // Taken away in one step, the clerk is gone for the member; the change log brings back only that.
  const held = { message: true, share: false, assign: true, manage: false };
  const none = { message: false, share: false, assign: false, manage: false };
  const taken = { userId: person.ref, botId: clerkId, rights: none, expected: held };
  await rpc(stack, "botAccess/set", taken, cookies);
  expect((await chart(stack, member)).some((each) => each.key === clerkKey)).toBe(false);
  await page.goto("/settings/changes");
  const latest = page.locator('main li[id^="change-"]').first();
  await expect(latest).toContainText(PERSON, { timeout: 60_000 });
  await latest.locator('[data-action="undo"]').click();
  await expect
    .poll(async () => (await accessOf(stack, cookies)).rights(person.ref, clerkId))
    .toEqual(["message", "assign"]);
  expect((await accessOf(stack, cookies)).rights(person.ref, fixtures.ada)).toEqual(["message"]);
});

test("a member reads the chart and cannot change it", async ({ browser, stack }, info) => {
  const person = await find(stack, member, (each) => each.name === PERSON);
  expect(person.title).toBe(TITLE);
  expect(
    await refusal(rpc(stack, "organization/set", { key: person.key, reportsTo: null }, member)),
  ).toEqual([403, "FORBIDDEN"]);

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openChart(view);
    await expect(row(view, person.key)).toContainText(TITLE);
    await expect(view.locator('[data-action="change-member"]')).toHaveCount(0);
  } finally {
    await context.close();
  }
  unreached(
    info,
    "organization-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
  unreached(
    info,
    "organization-bots-unread",
    "the stack always reaches the development Hermes; the API tests cover a chart without Bots",
  );
});
