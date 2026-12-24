import type { Page } from "@playwright/test";

import {
  answerDesktopCode,
  type Credentials,
  requestDesktopCode,
  signIn,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The desktop app's sign-in through the person's browser: /login inside the desktop window
// offers "Sign in with your browser" and waits, and /device in the browser approves or declines
// the code. The window here is a browser page with a stand-in for the desktop preload, which
// records the paths it is asked to open; the desktop spec drives the real one. Elements are
// found by id, name and data attributes, so the spec holds in both languages.

const browserButton = (page: Page) => page.locator('button[name="browser"]');
const desktopCode = (page: Page) => page.locator("#desktop-code");
const deviceCode = (page: Page) => page.locator("#device-code");
const outcome = (page: Page, name: string) => page.locator(`[data-outcome="${name}"]`);
const roster = (page: Page) => page.locator(`a[href="/bots/${fixtures.ada}"]`).first();

const readable = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Gives the page what the desktop preload exposes; `openInBrowser` records the path. */
async function asDesktop(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const opened: string[] = [];
    Object.defineProperty(window, "novogentOpenedPaths", { value: opened });
    Object.defineProperty(window, "novogentDesktop", {
      value: Object.freeze({
        platform: "linux",
        version: "0.0.0",
        setAttention() {},
        notify() {},
        setLanguage() {},
        setTheme() {},
        setCompanyLook() {},
        openInBrowser(path: string) {
          opened.push(path);
        },
        onOpen() {
          return () => {};
        },
        onCompanies() {
          return () => {};
        },
        onUpdate() {
          return () => {};
        },
        onWake() {
          return () => {};
        },
        onAnswer() {
          return () => {};
        },
      }),
    });
  });
}

/** The last path the window asked the desktop app to open in the browser. */
async function openedPath(page: Page): Promise<string> {
  const paths: unknown = await page.evaluate(() => Reflect.get(window, "novogentOpenedPaths"));
  const last = Array.isArray(paths) ? paths.at(-1) : undefined;
  if (typeof last !== "string") throw new Error("The window opened nothing in the browser.");
  return last;
}

/** Starts the desktop sign-in on /login and returns the code it shows. */
async function startInDesktop(page: Page): Promise<string> {
  await asDesktop(page);
  await page.goto("/login");
  await browserButton(page).click();
  await expect(desktopCode(page)).toBeVisible({ timeout: 30_000 });
  const path = await openedPath(page);
  const code = new URL(path, "http://localhost").searchParams.get("user_code");
  if (!code) throw new Error(`The window opened ${path}, which carries no code.`);
  return code;
}

async function signInHere(page: Page, stack: StackUrls, who: Credentials): Promise<void> {
  await page.context().addCookies(await signIn(stack, who));
}

test.use({ session: "signed-out" });

test("the desktop window signs in through the person's browser, where they approve its code", async ({
  page,
  browser,
  stack,
  owner,
  capture,
}) => {
  await asDesktop(page);
  await page.goto("/login");
  await expect(browserButton(page)).toBeVisible({ timeout: 30_000 });
  await expect(
    page.locator('button[name="passkey"]'),
    "the desktop window has no passkey prompt",
  ).toHaveCount(0);
  await expect(page.locator("#password"), "the password stays as the fallback").toBeVisible();
  await capture("desktop-sign-in", async (each) => {
    await asDesktop(each);
    await each.goto("/login");
    await expect(browserButton(each)).toBeVisible({ timeout: 30_000 });
  });

  // Keyboard only: the button starts the sign-in.
  await browserButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(desktopCode(page)).toBeVisible({ timeout: 30_000 });
  const path = await openedPath(page);
  expect(path).toMatch(/^\/device\?user_code=[A-Z0-9]{8}$/);
  const shown = await desktopCode(page).textContent();
  await capture("desktop-sign-in-waiting", async (each) => {
    await startInDesktop(each);
  });

  const approver = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: await owner.session(),
  });
  try {
    const browserPage = await approver.newPage();
    // Approve takes a press only after a moment in view; the page notes how it first appeared.
    await browserPage.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const approve = document.querySelector<HTMLButtonElement>('button[name="approve"]');
        if (!approve) return;
        Reflect.set(window, "novogentApproveAtFirst", approve.disabled);
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await browserPage.goto(path);
    await expect(deviceCode(browserPage), "the browser shows the same code").toHaveText(
      shown ?? "",
      { timeout: 30_000 },
    );
    expect(
      await browserPage.evaluate(() => Reflect.get(window, "novogentApproveAtFirst")),
      "a click carried over from another page approves nothing",
    ).toBe(true);
    const approve = browserPage.locator('button[name="approve"]');
    await expect(approve).toBeEnabled();
    // Another window over this one takes its focus and leaves it visible. Playwright keeps every
    // page focused, so the page is told what a browser would tell it.
    await browserPage.evaluate(() => {
      Object.defineProperty(document, "hasFocus", { value: () => false, configurable: true });
      window.dispatchEvent(new Event("blur"));
    });
    await expect(approve).toBeDisabled();
    await browserPage.waitForTimeout(1_500);
    await expect(approve, "under another window it never gets ready").toBeDisabled();
    const uncovered = await browserPage.evaluate(async () => {
      Reflect.deleteProperty(document, "hasFocus");
      window.dispatchEvent(new Event("focus"));
      await new Promise(requestAnimationFrame);
      return document.querySelector<HTMLButtonElement>('button[name="approve"]')?.disabled;
    });
    expect(uncovered, "the click that closed the other window approves nothing").toBe(true);
    await expect(approve).toBeEnabled();
    await approve.focus();
    await browserPage.keyboard.press("Enter");
    await expect(outcome(browserPage, "approved")).toBeVisible();
  } finally {
    await approver.close();
  }

  await expect(page, "the window signs in by itself").toHaveURL(/\/$/, { timeout: 30_000 });
  await expect(roster(page)).toBeVisible({ timeout: 60_000 });
});

test("a code declined in the browser leaves the desktop window signed out and says so", async ({
  page,
  stack,
  owner,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const code = await startInDesktop(page);
  await answerDesktopCode(stack, cookies, code, false);
  await expect(page.locator('[data-error="desktopSignIn.denied"]')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page).toHaveURL(/\/login$/);
  await capture("desktop-sign-in-declined", async (each) => {
    const shown = await startInDesktop(each);
    await answerDesktopCode(stack, cookies, shown, false);
    await expect(each.locator('[data-error="desktopSignIn.denied"]')).toBeVisible({
      timeout: 30_000,
    });
  });

  // Cancel stops the wait and offers the start again.
  await browserButton(page).click();
  await expect(desktopCode(page)).toBeVisible({ timeout: 30_000 });
  await page.locator('button[name="cancel"]').click();
  await expect(browserButton(page)).toBeVisible();

  unreached(
    info,
    "desktop-sign-in-expired",
    "a code expires ten minutes after the desktop app asked for it, longer than a smoke run waits",
  );
  unreached(
    info,
    "desktop-sign-in-failed",
    "the start fails only when the server does not answer, and the smoke stack always does",
  );
});

test("the approval page signs a browser in first, refuses a bad code and takes a typed one", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const first = await requestDesktopCode(stack);
  await page.goto(`/device?user_code=${first.userCode}`);
  await expect(page.locator("#password"), "a signed-out browser signs in first").toBeVisible({
    timeout: 30_000,
  });
  await capture("device-sign-in-first", async (each) => {
    const code = await requestDesktopCode(stack);
    await each.goto(`/device?user_code=${code.userCode}`);
    await expect(each.locator("#password")).toBeVisible({ timeout: 30_000 });
  });
  await page.locator("#email").fill(owner.email);
  await page.locator("#password").fill(owner.password);
  await page.locator("#password").press("Enter");
  await expect(deviceCode(page), "signed in, the page stays on the code").toHaveText(
    readable(first.userCode),
    { timeout: 30_000 },
  );
  await expect(page).toHaveURL(/\/device\?user_code=/);
  await capture("device-approve", async (each) => {
    await signInHere(each, stack, owner);
    const code = await requestDesktopCode(stack);
    await each.goto(`/device?user_code=${code.userCode}`);
    await expect(deviceCode(each)).toBeVisible({ timeout: 30_000 });
  });
  await page.locator('button[name="deny"]').click();
  await expect(outcome(page, "denied")).toBeVisible();

  await page.goto("/device?user_code=ZZZZZZZZ");
  await expect(outcome(page, "invalid")).toBeVisible({ timeout: 30_000 });
  await capture("device-invalid", async (each) => {
    await signInHere(each, stack, owner);
    await each.goto("/device?user_code=ZZZZZZZZ");
    await expect(outcome(each, "invalid")).toBeVisible({ timeout: 30_000 });
  });

  const typed = await requestDesktopCode(stack);
  await page.goto("/device");
  await expect(page.locator("#user-code")).toBeVisible({ timeout: 30_000 });
  await capture("device-enter-code", async (each) => {
    await signInHere(each, stack, owner);
    await each.goto("/device");
    await expect(each.locator("#user-code")).toBeVisible({ timeout: 30_000 });
  });
  // Keyboard only, typed as people read it, with the dash and in lower case.
  await page.locator("#user-code").fill(readable(typed.userCode).toLowerCase());
  await page.locator("#user-code").press("Enter");
  await expect(deviceCode(page)).toHaveText(readable(typed.userCode), { timeout: 30_000 });
  await page.locator('button[name="approve"]').click();
  await expect(outcome(page, "approved")).toBeVisible();
  await page.reload();
  await expect(outcome(page, "approved"), "a reload tells the same").toBeVisible({
    timeout: 30_000,
  });
});
