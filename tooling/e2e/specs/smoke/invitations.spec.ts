import type { BrowserContext, Page } from "@playwright/test";

import { createInvitationToken, newCredentials, Refused, rpc, signUp } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The superadmin's /invitations screen and the sign-up an invitation link opens. Elements are
// found by id, role and control type, not by text, so the specs hold in both languages.

const LIST = /\/rpc\/invitations\/list/;
const busy = (page: Page) => page.locator('main [role="status"][aria-busy="true"]');
const rows = (page: Page) => page.locator("main ul li");
const readyLink = (page: Page) => page.locator("main section input[readonly]");
const submit = (page: Page) => page.locator('form button[type="submit"]');

async function openInvitations(page: Page): Promise<void> {
  await page.goto("/invitations");
  await expect(page.locator("#invitation-label")).toBeVisible();
  await expect(busy(page)).toHaveCount(0, { timeout: 30_000 });
}

async function createLink(page: Page, label: string): Promise<string> {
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
  await page.locator('main a[href="/invitations"]').click();
  await expect(page).toHaveURL(/\/invitations$/);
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
  await page.locator("main section button").click();
  expect(
    await page.evaluate(() => navigator.clipboard.readText()),
    "Copy puts the link on the clipboard",
  ).toBe(link);
  await expect(rows(page).filter({ hasText: "Smoke copy" })).toHaveCount(1);

  await capture("invitation-created", async (each) => {
    await openInvitations(each);
    await createLink(each, "Smoke capture");
  });

  await createLink(page, "Smoke cancel");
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

test("the invitations show a skeleton while loading and an error whose retry recovers", async ({
  page,
  capture,
}) => {
  await capture(
    "invitations-loading",
    async (each) => {
      // The list request is held unanswered, as on a slow connection.
      await each.route(LIST, () => undefined);
      await each.goto("/invitations");
      await expect(busy(each)).toBeVisible();
    },
    { ignore: LIST },
  );

  const failList = async (each: Page) => {
    await each.route(LIST, (route) => route.abort("connectionrefused"));
    await each.goto("/invitations");
    // The query retries a failed connection three times with backoff before it reports it.
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  };
  await failList(page);
  await capture("invitations-error", failList);

  await page.unroute(LIST);
  await page.locator('main [role="alert"]').getByRole("button").click();
  await expect(page.locator('main [role="alert"]')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("#invitation-label")).toBeVisible();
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
    await expect(
      page.locator('a[href="/invitations"]'),
      "a member is not offered invitations",
    ).toHaveCount(0);
    await page.goto("/invitations");
    await expect(
      page.locator('main [role="alert"]'),
      "a member is refused the invitations",
    ).toBeVisible();
    await expect(page.locator("#invitation-label")).toHaveCount(0);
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
