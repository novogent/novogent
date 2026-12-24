import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  createInvitationToken,
  newCredentials,
  Refused,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// People (ADR-023, ADR-029): an owner opens a person, turns a permission and a Bot on, makes them an
// owner and a member again, and closes their account and opens it again. What each change opens is
// read as that person, on the page or by their own calls.

const fixtures = useDevelopmentBots();

test.describe.configure({ mode: "serial", timeout: 240_000 });

const NAME = `Smoke person ${randomBytes(3).toString("hex")}`;
const TALKS = { message: true, share: false, assign: false, manage: false };
const credentials = newCredentials(NAME);
let member: StateCookie[] = [];
let userId = "";

interface Status {
  signedIn?: boolean;
  superadmin?: boolean;
  permissions?: Record<string, boolean>;
}

const statusOf = async (stack: StackUrls, cookies: readonly StateCookie[]) =>
  (await rpc(stack, "access/status", undefined, cookies)) as Status;

const refusal = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: unknown) => (error instanceof Refused ? error.code : String(error)),
  );

const sheet = (page: Page) => page.locator(`[data-person-sheet="${userId}"]`);

async function openPerson(page: Page): Promise<void> {
  await page.goto("/people");
  await page.locator(`#person-${userId}`).click();
  await expect(sheet(page)).toBeVisible();
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  member = await signUp(
    stack,
    credentials,
    await createInvitationToken(stack, cookies, NAME, [{ botId: fixtures.ada, rights: TALKS }]),
  );
  const people = (await rpc(stack, "people/list", undefined, cookies)) as {
    id: string;
    name: string;
  }[];
  userId = people.find(({ name }) => name === NAME)?.id ?? "";
  expect(userId).not.toBe("");
});

test("an owner lets a person make Bots, and gives them a Bot", async ({
  page,
  browser,
  stack,
  capture,
}) => {
  expect(await refusal(rpc(stack, "people/list", undefined, member))).toBe("FORBIDDEN");
  await openPerson(page);
  await capture("person", openPerson);
  const makes = sheet(page).locator("#permission-makeBots").getByRole("switch");
  await makes.click();
  await expect(makes).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
  const bora = sheet(page).locator(`[data-access-pair="bot:${fixtures.bora}"]`);
  await bora.locator("button[aria-expanded]").click();
  await bora.getByRole("switch").first().click();
  await expect(bora.getByRole("switch").first()).toHaveAttribute("aria-checked", "true", {
    timeout: 30_000,
  });
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);

  expect((await statusOf(stack, member)).permissions).toMatchObject({
    makeBots: true,
    files: false,
    budget: false,
    invite: false,
  });
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await view.goto("/bots/new");
    await expect(view.locator('button[name="by-chat"]')).toBeVisible({ timeout: 60_000 });
    await expect(view.locator("[data-role]"), "ready-made Bots are an owner's").toHaveCount(0);
    await expect(view.locator("[data-from-link]")).toHaveCount(0);
    await view.goto(`/bots/${fixtures.bora}`);
    await expect(view.locator("#composer")).toBeVisible({ timeout: 60_000 });
  } finally {
    await context.close();
  }
});

test("an owner makes a person an owner, and a member again", async ({ page, owner, stack }) => {
  const { cookies } = await owner.session();
  expect(
    await refusal(rpc(stack, "transfer/setOwner", { userId, owner: true }, member)),
    "a member cannot make themselves an owner",
  ).toBe("FORBIDDEN");
  const role = (value: string) =>
    sheet(page).locator(`[data-role] label:has(input[value="${value}"])`);
  try {
    await openPerson(page);
    await role("owner").click();
    await expect(sheet(page).locator("[data-permissions]")).toHaveCount(0, { timeout: 30_000 });
    expect((await statusOf(stack, member)).superadmin, "the person picked is an owner").toBe(true);
    expect((await statusOf(stack, cookies)).superadmin, "and so is the one who picked").toBe(true);
    await role("member").click();
    await expect(sheet(page).locator("[data-permissions]")).toBeVisible({ timeout: 30_000 });
  } finally {
    if ((await statusOf(stack, member)).superadmin)
      await rpc(stack, "transfer/setOwner", { userId, owner: false }, cookies);
  }
  expect((await statusOf(stack, member)).superadmin).toBe(false);
  expect((await statusOf(stack, cookies)).superadmin, "the run's owner stays one").toBe(true);
});

test("a closed account is signed out and cannot sign in until it is opened again", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  try {
    await openPerson(page);
    await sheet(page).locator('[data-account="close"]').click();
    await expect(sheet(page).locator('[data-account="reopen"]')).toBeVisible({ timeout: 30_000 });
    expect(await refusal(rpc(stack, "bots/list", undefined, member))).toBe("UNAUTHORIZED");

    // A new context takes the owner's sign-in over unless it is told to start without one.
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: [], origins: [] },
    });
    try {
      const view = await context.newPage();
      await view.goto("/login");
      await view.locator("#email").fill(credentials.email);
      await view.locator("#password").fill(credentials.password);
      await view.locator("#password").press("Enter");
      await expect(view.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
      await expect(view).toHaveURL(/\/login/);
    } finally {
      await context.close();
    }

    await sheet(page).locator('[data-account="reopen"]').click();
    await expect(sheet(page).locator('[data-account="close"]')).toBeVisible({ timeout: 30_000 });
  } finally {
    await rpc(stack, "people/setOpen", { userId, open: true }, cookies).catch(() => undefined);
  }
});
