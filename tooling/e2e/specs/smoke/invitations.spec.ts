import type { BrowserContext, Page } from "@playwright/test";

import { createInvitationToken, newCredentials, Refused, rpc, signUp } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { busy } from "../../src/controls.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The invitations on /people and the sign-up an invitation link opens. Elements are
// found by id, role and control type, not by text, so the specs hold in both languages.

const MESSAGE = { message: true, share: false, assign: false, manage: false };
const NONE = { message: false, share: false, assign: false, manage: false };

const LIST = /\/rpc\/invitations\/list/;
const rows = (page: Page) => page.locator("[data-invitation]");
const readyLink = (page: Page) => page.locator("[data-invitation-link] input[readonly]");
const submit = (page: Page) => page.locator('form button[type="submit"]');

async function openInvitations(page: Page): Promise<void> {
  await page.goto("/people");
  await expect(page.locator("[data-invitations]")).toBeVisible();
  await expect(busy(page)).toHaveCount(0, { timeout: 30_000 });
}

async function openInvite(page: Page): Promise<void> {
  await openInvitations(page);
  await page.locator("[data-invite]").click();
  await expect(page.locator("#invitation-label")).toBeVisible();
}

const homeOf = (page: Page) => page.locator("main [data-home-bot]");

async function createLink(page: Page, label: string): Promise<string> {
  await openInvite(page);
  await page.locator("#invitation-label").fill(label);
  // Keyboard only: Enter in the label field submits the form.
  await page.locator("#invitation-label").press("Enter");
  await expect(readyLink(page)).toBeVisible();
  return readyLink(page).inputValue();
}

test("the superadmin opens the invitations from Settings, creates and copies a link and cancels another", async ({
  page,
  stack,
  capture,
}, info) => {
  await page.goto("/");
  await page.locator('[data-rail] a[href="/settings"]').click();
  await page.locator('main a[href="/settings/company"]').click();
  await page.locator('main a[href="/people"]').click();
  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

  // A used invitation stays listed, so the empty list exists only before any test of the run invites.
  await openInvitations(page);
  if ((await rows(page).count()) === 0)
    await capture("invitations-empty", async (each) => {
      await openInvitations(each);
      await expect(rows(each)).toHaveCount(0);
    });
  else unreached(info, "invitations-empty", "an earlier test of this run already invited someone");

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: stack.web,
  });
  const link = await createLink(page, "Smoke copy");
  expect(new URL(link).pathname).toBe("/login");
  expect(new URL(link).searchParams.get("invite")).toMatch(/^[\w-]{22}\.[\w-]{43}$/);
  await page.locator("[data-invitation-link] button").click();
  expect(
    await page.evaluate(() => navigator.clipboard.readText()),
    "Copy puts the link on the clipboard",
  ).toBe(link);
  await expect(rows(page).filter({ hasText: "Smoke copy" })).toHaveCount(1);

  await capture("invitation-created", async (each) => {
    await createLink(each, "Smoke capture");
  });

  await createLink(page, "Smoke cancel");
  await page.keyboard.press("Escape");
  const cancelRow = rows(page).filter({ hasText: "Smoke cancel" });
  await cancelRow.getByRole("button").click();
  await expect(
    cancelRow.getByRole("button"),
    "a cancelled link has nothing left to cancel",
  ).toHaveCount(0);

  await capture("invitations-list", async (each) => {
    await openInvitations(each);
    await expect(rows(each).filter({ hasText: "Smoke cancel" })).toHaveCount(1);
  });
  unreached(
    info,
    "invitations-overflow",
    "a list longer than the viewport needs more invitations than the captures make; rows truncate a long label to one line",
  );
});

test("an invited person gets the Bots the owner picked, chooses the one their home opens on, and loses it with its access", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  await openInvite(page);
  const pair = (botId: string) => page.locator(`[data-access-pair="bot:${botId}"]`);
  await page.locator("#invitation-label").fill("Smoke picked");
  for (const botId of [fixtures.ada, fixtures.bora]) {
    await pair(botId).locator("button[aria-expanded]").click();
    await pair(botId).getByRole("switch").first().click();
  }
  // Two Bots to talk to: the owner may name the first, and leaves the choice to the person here.
  await expect(page.locator('[data-name="primary-bot"]')).toBeVisible();
  await capture("invitation-bots", async (each) => {
    await openInvite(each);
    for (const botId of [fixtures.ada, fixtures.bora]) {
      const card = each.locator(`[data-access-pair="bot:${botId}"]`);
      await card.locator("button[aria-expanded]").click();
      await card.getByRole("switch").first().click();
    }
    await expect(each.locator('[data-name="primary-bot"]')).toBeVisible();
  });
  await submit(page).click();
  await expect(readyLink(page)).toBeVisible();
  const token = new URL(await readyLink(page).inputValue()).searchParams.get("invite") ?? "";
  await expect(rows(page).filter({ hasText: "Smoke picked" }).locator("[data-invited]")).toHaveText(
    /ada.*bora|bora.*ada/i,
  );

  const member = await signUp(stack, newCredentials("Smoke picked"), token);
  const wide = { width: 1280, height: 800 };
  const open = () =>
    browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      viewport: wide,
      storageState: { cookies: member, origins: [] },
    });
  const first = await open();
  const second = await open();
  try {
    const home = await first.newPage();
    await home.goto("/");
    const choice = (botId: string) => home.locator(`[data-home-choice="${botId}"]`);
    await expect(choice(fixtures.bora)).toBeVisible({ timeout: 60_000 });
    await expect(home.locator("[data-home-choice]")).toHaveCount(2);
    await expect(home.locator("[data-roster-link]")).toHaveCount(2);
    await choice(fixtures.bora).click();
    await expect(homeOf(home)).toHaveAttribute("data-home-bot", fixtures.bora);
    await home.reload();
    await expect(homeOf(home)).toHaveAttribute("data-home-bot", fixtures.bora);
    const elsewhere = await second.newPage();
    await elsewhere.goto("/");
    await expect(homeOf(elsewhere)).toHaveAttribute("data-home-bot", fixtures.bora);

    // The owner's own home and the company's main Bot stay as they were.
    await page.setViewportSize(wide);
    await page.goto("/");
    await expect(homeOf(page)).toHaveAttribute("data-home-bot", fixtures.main);

    // Taken away, the Bot leaves the open home at once and its saved link opens nothing.
    const { grants } = (await rpc(stack, "botAccess/state", undefined, cookies)) as {
      grants: { userId: string; botId: string; rights: typeof MESSAGE }[];
    };
    const chart = (await rpc(stack, "organization/chart", undefined, cookies)) as {
      members: { kind: string; ref: string; name: string }[];
    };
    const userId = chart.members.find(({ name }) => name === "Smoke picked")?.ref ?? "";
    expect(grants.filter((each) => each.userId === userId).map(({ rights }) => rights)).toEqual([
      MESSAGE,
      MESSAGE,
    ]);
    const take = (botId: string) =>
      rpc(stack, "botAccess/set", { userId, botId, rights: NONE, expected: MESSAGE }, cookies);
    await take(fixtures.bora);
    await expect(homeOf(home)).toHaveAttribute("data-home-bot", fixtures.ada);
    await elsewhere.goto(`/bots/${fixtures.bora}`);
    await expect(elsewhere.locator('[id^="chat-gone"]')).toBeVisible({ timeout: 30_000 });

    // Without any Bot the home says whom to ask, and a Bot given in Organization appears by itself.
    await take(fixtures.ada);
    await expect(home.locator('main a[href="/company/organization"]')).toBeVisible();
    await expect(home.locator('a[href="/bots/new"]')).toHaveCount(0);
    const give = { userId, botId: fixtures.ada, rights: MESSAGE, expected: NONE };
    await rpc(stack, "botAccess/set", give, cookies);
    await expect(homeOf(home)).toHaveAttribute("data-home-bot", fixtures.ada);
  } finally {
    await first.close();
    await second.close();
  }
});

test("the invitations show a skeleton while loading and an error whose retry recovers", async ({
  page,
  capture,
}) => {
  await capture(
    "invitations-loading",
    async (each) => {
      // The list request is held unanswered, as on a slow connection.
      await each.route(LIST, () => undefined);
      await each.goto("/people");
      await expect(each.locator("[data-invitations]").locator('[aria-busy="true"]')).toBeVisible();
    },
    { ignore: LIST },
  );

  const failList = async (each: Page) => {
    await each.route(LIST, (route) => route.abort("connectionrefused"));
    await each.goto("/people");
    // The query retries a failed connection three times with backoff before it reports it.
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  };
  await failList(page);
  await capture("invitations-error", failList);

  await page.unroute(LIST);
  await page.locator('main [role="alert"]').getByRole("button").click();
  await expect(page.locator('main [role="alert"]')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("[data-invitations]")).toBeVisible();
});

test.describe("signed out", () => {
  test.use({ session: "signed-out" });

  test("a person signs up once through an invitation link; a used or cancelled link is refused", async ({
    page,
    browser,
    owner,
    stack,
    capture,
  }, info) => {
    const { cookies } = await owner.session();
    const token = await createInvitationToken(stack, cookies, "Smoke member");
    const cancelled = await createInvitationToken(stack, cookies);
    await rpc(stack, "invitations/revoke", { id: cancelled.split(".")[0] }, cookies);

    const openInvited = async (each: Page) => {
      await each.goto(`/login?invite=${token}`);
      await expect(each.locator("#name")).toBeVisible();
    };
    await capture("invited-sign-up", openInvited);

    // The password fallback; passkeys.spec.ts signs a member up with a passkey.
    const member = newCredentials("Smoke member");
    await openInvited(page);
    await page.locator("#name").fill(member.name);
    await page.locator("#email").fill(member.email);
    await page.locator('main button[name="method"]').click();
    await page.locator("#password").fill(member.password);
    const access = page.waitForResponse(/\/rpc\/access\/status/);
    await submit(page).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`)).toBeVisible({ timeout: 60_000 });
    await access;
    await expect(page.locator('a[href="/people"]'), "a member is not offered People").toHaveCount(
      0,
    );
    await page.goto("/people");
    await expect(
      page.locator("#people-forbidden"),
      "a member who may not invite reads whom to ask",
    ).toBeVisible();
    await expect(page.locator("[data-invite]")).toHaveCount(0);
    unreached(
      info,
      "invitations-forbidden",
      "asserted above but not captured: the capture contexts open signed out in this test, and the member exists only inside it",
    );

    const refused = async (each: Page, link: string) => {
      await each.goto(`/login?invite=${link}`);
      await expect(each.locator('main [role="alert"]')).toBeVisible();
      await expect(each.locator("#name")).toHaveCount(0);
    };
    await capture("invitation-used", (each) => refused(each, token));

    let fresh: BrowserContext | undefined;
    try {
      fresh = await browser.newContext({ baseURL: stack.web, serviceWorkers: "block" });
      await refused(await fresh.newPage(), cancelled);
    } finally {
      await fresh?.close();
    }

    const reuse = await signUp(stack, newCredentials(), token).catch((error: unknown) => error);
    expect(reuse, "the auth API refuses a used invitation").toBeInstanceOf(Refused);
    expect(reuse).toMatchObject({ status: 403, code: "INVITATION_USED" });
    unreached(
      info,
      "invitation-expired",
      "an invitation works for 48 hours; the auth and API tests create one in the past instead",
    );
  });
});
