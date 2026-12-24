import type { BrowserContext, Page } from "@playwright/test";

import {
  type Credentials,
  createInvitationToken,
  newCredentials,
  signIn,
  type StateCookie,
} from "../../src/account.ts";
import { addAuthenticator } from "../../src/authenticator.ts";
import { unreached } from "../../src/capture.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// /settings/security: passkeys, the password and signed-in devices. Every test signs in with a
// session of its own, because closing a device or confirming identity ends a session and the
// run's shared owner session must outlive this spec. Elements are found by id, name, data-action
// and control type, so the spec holds in both languages.

const LIST_SESSIONS = /\/api\/auth\/list-sessions/;
/** Not the owner's: the run's passwords are 32 characters. */
const WRONG_PASSWORD = "not-the-password";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

const addPasskey = (page: Page) => page.locator("#add-passkey");
const removePasskey = (page: Page) => page.locator('[data-action="remove-passkey"]');

async function signInHere(page: Page, stack: StackUrls, who: Credentials): Promise<void> {
  await page.context().addCookies(await signIn(stack, who));
}

async function openSecurity(page: Page): Promise<void> {
  await page.goto("/settings/security");
  await expect(addPasskey(page)).toBeVisible({ timeout: 30_000 });
}

test.use({ session: "signed-out" });

test("the owner opens sign-in and security from settings and adds and removes a passkey", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  await signInHere(page, stack, owner);
  await page.goto("/settings");
  await page.locator('a[href="/settings/security"]').click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(addPasskey(page)).toBeVisible({ timeout: 30_000 });

  await capture("security", async (each) => {
    await signInHere(each, stack, owner);
    await openSecurity(each);
  });

  await addAuthenticator(page);
  // Keyboard only: the add row is a button.
  await addPasskey(page).focus();
  await page.keyboard.press("Enter");
  await expect(removePasskey(page)).toHaveCount(1, { timeout: 30_000 });
  await expect(
    removePasskey(page),
    "the owner has a password, so the passkey can go",
  ).toBeEnabled();
  await removePasskey(page).click();
  await expect(removePasskey(page)).toHaveCount(0);

  // A wrong current password is told on its own field; the run's owner password stays as it is.
  await page.locator("#password-open").click();
  await page.locator('input[name="current-password"]').fill(WRONG_PASSWORD);
  await page.locator('input[name="new-password"]').fill(WRONG_PASSWORD);
  await page.locator('input[name="new-password"]').press("Enter");
  await expect(page.locator('input[name="current-password"]')).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.locator('input[name="new-password"]')).not.toHaveAttribute("aria-invalid");
});

test("a person signs another device out, and that device is asked to sign in again", async ({
  page,
  browser,
  stack,
  owner,
}) => {
  await signInHere(page, stack, owner);
  let other: BrowserContext | undefined;
  try {
    other = await browser.newContext({
      baseURL: stack.web,
      userAgent: FIREFOX,
      serviceWorkers: "block",
    });
    // Through the form, so better-auth records this browser's user agent with the session.
    const otherPage = await other.newPage();
    await otherPage.goto("/login");
    await otherPage.locator("#email").fill(owner.email);
    await otherPage.locator("#password").fill(owner.password);
    await otherPage.locator("#password").press("Enter");
    await expect(otherPage).toHaveURL(/\/$/, { timeout: 30_000 });

    await openSecurity(page);
    const row = page.locator("main li").filter({ hasText: "Firefox" });
    await expect(row).toHaveCount(1);
    await row.locator('[data-action="sign-out-device"]').click();
    await expect(row).toHaveCount(0);

    await otherPage.goto("/settings");
    await expect(otherPage, "the closed device lands on sign-in").toHaveURL(/\/login/);
  } finally {
    await other?.close();
  }
});

test("an old sign-in is asked to confirm it is the person, in place, before anything shows", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  /** Answers the device list as better-auth does for a sign-in older than a day. */
  const stale = async (each: Page, times: number) => {
    let left = times;
    await each.route(LIST_SESSIONS, async (route) => {
      if (left-- <= 0) return route.continue();
      const response = await route.fetch();
      await route.fulfill({
        response,
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ code: "SESSION_NOT_FRESH", message: "Session is not fresh" }),
      });
    });
  };

  await capture("security-confirm", async (each) => {
    await signInHere(each, stack, owner);
    await stale(each, Number.POSITIVE_INFINITY);
    await each.goto("/settings/security");
    await expect(each.locator("#confirm-identity")).toBeVisible({ timeout: 30_000 });
  });

  await signInHere(page, stack, owner);
  await stale(page, 1);
  await page.goto("/settings/security");
  await expect(page.locator("#confirm-identity")).toBeVisible({ timeout: 30_000 });
  await expect(addPasskey(page), "nothing else shows before the person confirms").toHaveCount(0);
  await page.locator('input[name="current-password"]').fill(WRONG_PASSWORD);
  await page.locator('input[name="current-password"]').press("Enter");
  await expect(
    page.locator('input[name="current-password"]'),
    "a wrong password is refused in place",
  ).toHaveAttribute("aria-invalid", "true");
  // Keyboard only: Enter in the password field confirms.
  await page.locator('input[name="current-password"]').fill(owner.password);
  await page.locator('input[name="current-password"]').press("Enter");
  await expect(addPasskey(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#confirm-identity")).toHaveCount(0);
});

test("a passkey-only member keeps their only passkey, sets a fallback password and signs in with it", async ({
  page,
  stack,
  owner,
}, info) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke fallback");
  const member = newCredentials("Smoke fallback");
  await addAuthenticator(page);
  await page.goto(`/login?invite=${token}`);
  await page.locator("#name").fill(member.name);
  await page.locator("#email").fill(member.email);
  await page.locator("#email").press("Enter");
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });

  await openSecurity(page);
  await expect(removePasskey(page)).toHaveCount(1);
  await expect(removePasskey(page), "the only way in cannot be removed").toBeDisabled();

  await page.locator("#password-open").click();
  await page.locator('input[name="new-password"]').fill(member.password);
  await page.locator('input[name="new-password"]').press("Enter");
  await expect(page.locator('main [role="status"]').filter({ hasText: /\S/ })).toBeVisible();
  await expect(removePasskey(page), "a password is another way in").toBeEnabled();

  await page.context().clearCookies();
  const fresh: StateCookie[] = await signIn(stack, member);
  expect(fresh.length, "the fallback password signs the member in").toBeGreaterThan(0);
  unreached(
    info,
    "security-saving",
    "the buttons read 'Saving…' and 'Waiting for your passkey…' only while a request runs, which the stack answers in milliseconds",
  );
});

test("a code on this page signs a phone in, and the phone appears among the devices", async ({
  page,
  stack,
  owner,
  playwright,
}) => {
  await signInHere(page, stack, owner);
  await openSecurity(page);
  const made = page.waitForResponse(/\/api\/auth\/phone\/pairing-code$/);
  await page.locator('[data-action="pair-phone"]').click();
  const { code } = (await (await made).json()) as { code: string };
  await expect(page.locator("[data-pairing] [data-qr]")).toBeVisible();

  // The phone: a client with no cookie of this browser.
  const phone = await playwright.request.newContext({
    userAgent: "Novogent/0.0.0 (iPhone)",
    extraHTTPHeaders: { origin: stack.web },
  });
  const pair = () => phone.post(`${stack.web}/api/auth/phone/pair`, { data: { code } });
  expect((await pair()).status()).toBe(200);
  await expect(page.locator("[data-pairing]")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('[data-action="sign-out-device"]').first()).toBeVisible();
  expect((await pair()).status(), "the code works once").toBe(400);
  await phone.dispose();
});
