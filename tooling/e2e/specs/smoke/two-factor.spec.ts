import type { Page } from "@playwright/test";

import { createInvitationToken, newCredentials, signUp } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";
import { authenticatorCode } from "../../src/totp.ts";

// An authenticator app on an account of its own: turned on in Settings, asked for after the password
// on /login, replaced by a backup code, and turned off. The spec computes the app's codes itself.

test.use({ session: "signed-out" });

const step = (page: Page, name: string) => page.locator(`[data-authenticator="${name}"]`);
const code = (page: Page) => page.locator('input[name="code"]');

async function givePassword(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#password").press("Enter");
  await expect(code(page)).toBeFocused({ timeout: 30_000 });
}

test("a member turns on an authenticator app, signs in with its code or a backup code, and turns it off", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const member = newCredentials("Smoke codes");
  const token = await createInvitationToken(stack, cookies, "Smoke codes");
  await page.context().addCookies(await signUp(stack, member, token));

  await page.goto("/settings/security");
  await page.locator("#authenticator-on").click();
  await page.locator('input[name="authenticator-password"]').fill(member.password);
  await page.keyboard.press("Enter");
  // The backup codes come first, so nobody is asked for codes without having them.
  await expect(step(page, "codes")).toBeVisible({ timeout: 30_000 });
  const backup = await page.locator("[data-backup-code]").allTextContents();
  expect(backup).toHaveLength(10);
  await page.locator('button[name="codes-saved"]').click();
  await expect(step(page, "app").locator("[data-qr]")).toBeVisible();
  const key = (await page.locator("[data-setup-key]").textContent()) ?? "";
  await code(page).fill("000000");
  await expect(code(page), "a wrong code turns nothing on").toHaveAttribute("aria-invalid", "true");
  // The last digit sends it.
  await code(page).pressSequentially(authenticatorCode(key));
  await expect(page.locator("#authenticator-off")).toBeVisible({ timeout: 30_000 });

  await page.context().clearCookies();
  await givePassword(page, member.email, member.password);
  await capture("sign-in-code", async (each) => {
    await givePassword(each, member.email, member.password);
  });
  await page.locator('button[name="back"]').click();
  await expect(page.locator("#password"), "Back asks for the password again").toHaveValue("");
  await page.locator("#password").fill(member.password);
  await page.locator("#password").press("Enter");
  await code(page).pressSequentially(authenticatorCode(key));
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });

  await page.context().clearCookies();
  await givePassword(page, member.email, member.password);
  await page.locator('button[name="code-kind"]').click();
  await code(page).fill(backup[0] ?? "");
  await code(page).press("Enter");
  await expect(page, "a backup code signs in where the app is lost").toHaveURL(/\/$/, {
    timeout: 30_000,
  });

  await page.goto("/settings/security");
  await page.locator("#authenticator-off").click();
  await page.locator('input[name="authenticator-password"]').fill(member.password);
  await page.keyboard.press("Enter");
  await expect(page.locator("#authenticator-on")).toBeVisible({ timeout: 30_000 });
});
