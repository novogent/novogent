import type { BrowserContext, Page } from "@playwright/test";

import { createInvitationToken, newCredentials } from "../../src/account.ts";
import { addAuthenticator } from "../../src/authenticator.ts";
import { unreached } from "../../src/capture.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Passkeys on /login, with Chromium's virtual authenticator standing in for the device's: an
// invited person creates an account with a passkey, signs out and signs in again with it, and a
// device without the passkey is told the prompt closed. Elements are found by id, name and control
// type, so the spec holds in both languages.

const submit = (page: Page) => page.locator('form button[type="submit"]');
const passkeyButton = (page: Page) => page.locator('main button[name="passkey"]');
const alert = (page: Page) => page.locator('main [role="alert"]');
const rosterLink = (page: Page) => page.locator(`a[href="/bots/${fixtures.ada}"]`);

async function openSignIn(page: Page): Promise<void> {
  await page.goto("/login");
  await expect(passkeyButton(page)).toBeVisible();
}

test.describe("signed out", () => {
  test.use({ session: "signed-out" });

  test("an invited person creates an account with a passkey and signs in with it again", async ({
    page,
    owner,
    stack,
  }, info) => {
    const { cookies } = await owner.session();
    const token = await createInvitationToken(stack, cookies, "Smoke passkey");
    await addAuthenticator(page);

    await page.goto(`/login?invite=${token}`);
    await expect(page.locator("#name")).toBeVisible();
    await expect(page.locator("#password"), "a passkey is the first choice").toHaveCount(0);
    const member = newCredentials("Smoke passkey");
    await page.locator("#name").fill(member.name);
    await page.locator("#email").fill(member.email);
    // Keyboard only: Enter in the email field submits the form and opens the passkey prompt.
    await page.locator("#email").press("Enter");
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(rosterLink(page)).toBeVisible({ timeout: 60_000 });

    // The email field asks for a passkey challenge as the page opens; held back, it is still on its
    // way when the button is pressed. The server keeps one challenge per browser, so the button waits.
    const challenges: string[] = [];
    await page.route("**/passkey/generate-authenticate-options", async (route) => {
      const field = challenges.length === 0;
      challenges.push(field ? "field asked" : "button asked");
      const response = await route.fetch();
      if (field) {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        challenges.push("field answered");
      }
      await route.fulfill({ response });
    });
    await page.context().clearCookies();
    await openSignIn(page);
    await expect
      .poll(() => challenges[0], "the email field offers the passkey")
      .toBe("field asked");
    await passkeyButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(page, "the passkey signs the member in").toHaveURL(/\/$/, { timeout: 30_000 });
    expect(challenges).toEqual(["field asked", "field answered", "button asked"]);
    await page.unrouteAll();
    await expect(rosterLink(page)).toBeVisible({ timeout: 60_000 });
    await expect(
      page.locator('a[href="/invitations"]'),
      "the session is the member's, who is not offered invitations",
    ).toHaveCount(0);

    unreached(
      info,
      "passkey-waiting",
      "the button reads 'Waiting for your passkey…' only while the prompt is open, which the virtual authenticator answers at once",
    );
  });

  test("a device without the passkey is told the prompt closed and keeps the password way", async ({
    page,
    capture,
  }) => {
    const closed = async (each: Page) => {
      await addAuthenticator(each);
      await openSignIn(each);
      await passkeyButton(each).click();
      // The alert names its catalog key, so the spec tells "prompt closed" from a generic failure.
      await expect(alert(each)).toHaveAttribute("data-error", "errors.passkeyCancelled", {
        timeout: 30_000,
      });
      await expect(each).toHaveURL(/\/login$/);
      await expect(each.locator("#password")).toBeVisible();
    };
    await closed(page);
    await capture("passkey-sign-in-closed", closed);
  });

  test("a sign-up started twice with one email is refused before the prompt opens", async ({
    browser,
    owner,
    stack,
  }) => {
    const { cookies } = await owner.session();
    const token = await createInvitationToken(stack, cookies);
    let other: BrowserContext | undefined;
    try {
      other = await browser.newContext({ baseURL: stack.web, serviceWorkers: "block" });
      const page = await other.newPage();
      await page.goto(`/login?invite=${token}`);
      await page.locator("#name").fill(owner.name);
      await page.locator("#email").fill(owner.email);
      await submit(page).click();
      await expect(alert(page), "the owner's email is taken").toBeVisible();
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await other?.close();
    }
  });
});
