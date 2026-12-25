import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";

import {
  createInvitationToken,
  developmentBots,
  newCredentials,
  Refused,
  rpc,
  signUp,
  takesOwnerSignUp,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { expect, test } from "../../src/test.ts";

// /login on the run's empty database: the first visit gets the owner sign-up, and once the owner
// exists the page offers sign-in only. A sign-up asks for a passkey first; the run's owner signs
// up with the password fallback, because every signed-in spec signs in with that password, and
// passkeys.spec.ts covers the passkey path. Fields are found by id and control type, not by text, so
// the specs hold in both languages. The first test carries the `@first-visit` tag, which the
// config runs as its own project before every other spec, so it meets the empty database before
// any signed-in spec makes the owner through the API.

const submit = (page: Page) => page.locator('form button[type="submit"]');
const methodSwitch = (page: Page) => page.locator('main button[name="method"]');
const fieldErrors = (page: Page) => page.locator('form [role="alert"]:not([data-error])');
const formAlert = (page: Page) => page.locator("form [data-error]");
const rosterLink = (page: Page, bot: string) => page.locator(`a[href="/bots/${bot}"]`);

/** Whether `url` is the sign-in holding `back`, the page it returns to. */
const signInFor = (back: string) => (url: URL) =>
  url.pathname === "/login" && url.searchParams.get("redirect") === back;

/** The owner sign-up opened without the installer's link, so it asks for the owner code. */
async function openOwnerSignUp(page: Page): Promise<void> {
  await page.goto("/login");
  await expect(page.locator("#name")).toBeVisible();
  await expect(page.locator("#ownerCode")).toBeVisible();
}

async function openSignIn(page: Page): Promise<void> {
  await page.goto("/login");
  await expect(page.locator("#email")).toBeVisible();
  await expect(page.locator("#name")).toHaveCount(0);
}

/** A wrong password the account could not have: the account's own is 32 characters. */
const wrongPassword = () => `wrong-${randomBytes(6).toString("hex")}`;

test.describe("signed out", () => {
  test.use({ session: "signed-out" });

  test(
    "the first visit makes the owner: the owner sign-up checks its fields and the first account becomes the superadmin",
    { tag: "@first-visit" },
    async ({ page, browser, owner, stack, capture }, info) => {
      expect(
        await takesOwnerSignUp(stack),
        "the owner sign-up needs the run's empty database, so this test runs before any signed-in spec",
      ).toBe(true);

      await page.goto("/bots");
      await expect(page, "a signed-out visit lands on /login").toHaveURL(signInFor("/bots"));
      await expect(page.locator("#name")).toBeVisible();

      await capture("owner-sign-up", openOwnerSignUp);
      await expect(page.locator("#password"), "a passkey is the first choice").toHaveCount(0);
      await capture("owner-sign-up-invalid", async (each) => {
        await openOwnerSignUp(each);
        await submit(each).click();
        await expect(fieldErrors(each)).toHaveCount(3);
      });
      await capture("owner-sign-up-password", async (each) => {
        await openOwnerSignUp(each);
        await methodSwitch(each).click();
        await submit(each).click();
        await expect(fieldErrors(each)).toHaveCount(4);
      });
      await capture("owner-sign-up-code-refused", async (each) => {
        await openOwnerSignUp(each);
        const guess = newCredentials();
        await each.locator("#ownerCode").fill("not-the-code");
        await each.locator("#name").fill(guess.name);
        await each.locator("#email").fill(guess.email);
        await submit(each).click();
        await expect(formAlert(each), "the server refuses a wrong owner code").toBeVisible();
      });
      unreached(
        info,
        "owner-sign-up-pending",
        "the button reads 'Working…' only while the request runs, which the stack answers in milliseconds",
      );

      // A second visitor who opened the page while the installation was still empty.
      const late = await browser.newContext({ baseURL: stack.web, serviceWorkers: "block" });
      const latePage = await late.newPage();
      await openOwnerSignUp(latePage);

      // The installer's link carries the code in its fragment: the form sends it without asking
      // and the address drops it.
      await page.goto(`/login#owner=${encodeURIComponent(stack.ownerCode)}`);
      await expect(page.locator("#name")).toBeVisible();
      await expect(page.locator("#ownerCode")).toHaveCount(0);
      await expect(page).toHaveURL(/\/login$/);
      await page.locator("#name").fill(owner.name);
      await page.locator("#email").fill(owner.email);
      await methodSwitch(page).click();
      await page.locator("#password").fill(owner.password);
      await submit(page).click();
      // The first account is welcomed; the development Hermes already has Bots, so they "arrive".
      await expect(page).toHaveURL(/\/welcome$/, { timeout: 60_000 });
      await page.locator('main button[name="start"]').click();
      // This device's language and look, kept as they are.
      await expect(page).toHaveURL(/\/welcome\/look$/, { timeout: 60_000 });
      await page.locator('main button[name="continue"]').click();
      await expect(page).toHaveURL(/\/welcome\/arrived$/, { timeout: 60_000 });
      // The URL can change while the look step still shows its own Continue button.
      await expect(page.locator("main .ng-face").first()).toBeVisible();
      await page.locator('main button[name="continue"]').click();
      await expect(page).toHaveURL(/\/$/);
      // The first Bot list attaches the development Hermes gateway, which can take a while.
      const fixtures = await developmentBots(stack, owner);
      await expect(rosterLink(page, fixtures.ada)).toBeVisible({ timeout: 120_000 });
      await page.locator('a[href="/settings"]').filter({ visible: true }).first().click();
      await page
        .locator('main a[href="/settings/company"]')
        .filter({ visible: true })
        .first()
        .click();
      await expect(
        page.locator('a[href="/people"]').filter({ visible: true }),
        "the superadmin finds People in Settings",
      ).toBeVisible();
      expect(await takesOwnerSignUp(stack)).toBe(false);

      // The late visitor's form still says "owner"; the server refuses it all the same, before
      // any passkey prompt opens.
      const stranger = newCredentials();
      await latePage.locator("#ownerCode").fill(stack.ownerCode);
      await latePage.locator("#name").fill(stranger.name);
      await latePage.locator("#email").fill(stranger.email);
      await submit(latePage).click();
      await expect(formAlert(latePage), "the server refuses a second owner").toBeVisible();
      await expect(latePage).toHaveURL(/\/login$/);
      await late.close();
      unreached(
        info,
        "sign-up-closed",
        "asserted above but not captured: the refusal needs a page loaded before the owner existed, a race each capture pass cannot replay",
      );
    },
  );

  test("once the owner exists, /login offers sign-in only and the server refuses a public sign-up", async ({
    stack,
    capture,
  }) => {
    await capture("sign-in", openSignIn);
    await capture("sign-in-invalid", async (each) => {
      await openSignIn(each);
      await submit(each).click();
      await expect(fieldErrors(each)).toHaveCount(2);
    });

    const refusal = await signUp(stack, newCredentials()).catch((error: unknown) => error);
    expect(refusal, "a public sign-up through the auth API").toBeInstanceOf(Refused);
    expect(refusal).toMatchObject({ status: 403, code: "SIGN_UP_CLOSED" });
  });

  test("sign-in refuses a wrong password and signs the owner in by keyboard", async ({
    page,
    owner,
    stack,
    capture,
  }) => {
    const fixtures = await developmentBots(stack, owner);
    await capture("sign-in-refused", async (each) => {
      await openSignIn(each);
      await each.locator("#email").fill(owner.email);
      await each.locator("#password").fill(wrongPassword());
      await submit(each).click();
      await expect(formAlert(each)).toBeVisible();
    });

    await page.goto(`/bots/${fixtures.ada}`);
    await expect(page.locator("#email")).toBeVisible();
    await page.locator("#email").fill(owner.email);
    await page.locator("#password").fill(wrongPassword());
    await submit(page).click();
    await expect(formAlert(page), "a wrong password is refused").toBeVisible();
    await expect(page).toHaveURL(signInFor(`/bots/${fixtures.ada}`));

    // Keyboard only: Enter in the password field submits the form.
    await page.locator("#password").fill(owner.password);
    await page.locator("#password").press("Enter");
    await expect(page, "the sign-in opens the page that was asked for").toHaveURL(
      new RegExp(`/bots/${fixtures.ada}$`),
      {
        timeout: 60_000,
      },
    );
  });
});

test.describe("signed in", () => {
  test("a server that stops answering keeps the session: the sign-in waits and returns to the page", async ({
    page,
    owner,
    stack,
  }) => {
    const fixtures = await developmentBots(stack, owner);
    // A restarting server's paths answer 500 through the development proxy.
    let away = true;
    await page.route("**/api/auth/get-session*", (route) =>
      away ? route.fulfill({ status: 500, body: "" }) : route.fallback(),
    );
    await page.goto(`/bots/${fixtures.ada}`);
    await expect(page, "the page gives up waiting").toHaveURL(signInFor(`/bots/${fixtures.ada}`), {
      timeout: 30_000,
    });
    away = false;
    await expect(page, "the session still holds once the server answers").toHaveURL(
      new RegExp(`/bots/${fixtures.ada}$`),
      { timeout: 30_000 },
    );
  });

  test("moving to another page offline stays in the app instead of asking to sign in", async ({
    browser,
    owner,
    stack,
  }) => {
    const { cookies } = await owner.session();
    const { ada: botId } = await developmentBots(stack, owner);
    const name = `Offline ${randomBytes(3).toString("hex")}`;
    const rights = { message: true, share: false, assign: false, manage: false };
    const token = await createInvitationToken(stack, cookies, name, [{ botId, rights }]);
    const member = await signUp(stack, newCredentials(name), token);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: member, origins: [] },
    });
    const page = await context.newPage();
    const nav = (path: string) => page.locator(`nav a[href="${path}"]`).first();
    await page.goto("/board");
    await nav("/files").click();
    await expect(page).toHaveURL(/\/files$/);
    // A change of the person's access makes the page forget everything no screen shows.
    const { members } = (await rpc(stack, "organization/chart", undefined, cookies)) as {
      members: { ref: string; name: string }[];
    };
    const userId = members.find((each) => each.name === name)?.ref ?? "";
    const readAgain = page.waitForResponse(/\/rpc\/settings\/menu/);
    await rpc(
      stack,
      "botAccess/set",
      { userId, botId, rights: { ...rights, share: true }, expected: rights },
      cookies,
    );
    await readAgain;
    // The session was confirmed over a minute ago, so the next page asks about it again.
    await page.clock.setSystemTime(Date.now() + 90_000);
    await context.setOffline(true);
    await nav("/board").click();
    await expect(page).toHaveURL(/\/board$/);
    await expect(page.locator("main")).toBeVisible();
    await context.close();
  });

  test("a signed-in visit to /login goes on to the page it names, never off the app", async ({
    page,
    stack,
    owner,
  }) => {
    const fixtures = await developmentBots(stack, owner);
    await page.goto(`/login?redirect=${encodeURIComponent(`/bots/${fixtures.ada}`)}`);
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`), { timeout: 30_000 });
    await page.goto(`/login?redirect=${encodeURIComponent(`//example.com/bots/${fixtures.ada}`)}`);
    // The home, or the welcome on an installation not yet set up: either way this app.
    await expect(page, "an address off the app stays in the app").toHaveURL(
      (url) => url.origin === new URL(stack.web).origin && /^\/(welcome)?$/.test(url.pathname),
      { timeout: 30_000 },
    );
  });
});
