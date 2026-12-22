import { test as base, type Page } from "@playwright/test";

import { createOwner, developmentBots, type Owner, sharedOwner } from "./account.ts";
import { type Capture, createCapture } from "./capture.ts";
import type { StackUrls } from "./stack/stack.ts";

/** Whether a test's browser starts signed in as the run's owner. */
export type Session = "signed-in" | "signed-out";

interface TestFixtures {
  session: Session;
  /** Whether the app may still offer notifications; otherwise the browser has said "Not now". */
  notificationOffer: boolean;
  capture: Capture;
}

interface WorkerFixtures {
  stack: StackUrls;
  owner: Owner;
}

/** The stack global setup started; a spec run without it would reach whatever answers. */
function stackFromEnv(): StackUrls {
  const web = process.env.E2E_WEB_URL;
  const server = process.env.E2E_SERVER_URL;
  const ownerCode = process.env.E2E_OWNER_CODE;
  if (!web || !server || !ownerCode)
    throw new Error(
      "No smoke stack: E2E_WEB_URL, E2E_SERVER_URL or E2E_OWNER_CODE is unset. Run specs through `pnpm smoke`, whose global setup starts the stack.",
    );
  return { web, server, ownerCode };
}

/**
 * A failed test's error context records the page's accessibility snapshot,
 * which includes the value of a password field, so password fields are emptied
 * before the context closes.
 */
async function clearPasswords(page: Page): Promise<void> {
  if (page.isClosed()) return;
  await page
    .locator('input[type="password"]')
    .evaluateAll((inputs) => {
      for (const input of inputs) if (input instanceof HTMLInputElement) input.value = "";
    })
    .catch(() => undefined);
}

/**
 * The `test` every spec imports. `owner` is the run's superadmin, the first
 * account of the stack's empty database; it is signed in, or signed up, only
 * when a test starts signed in, so a signed-out spec can still meet the owner
 * sign-up. `session` picks whether a test's page starts signed in as the owner,
 * and `capture` records the evidence of a state.
 */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  stack: [
    // oxlint-disable-next-line no-empty-pattern -- Playwright reads fixture dependencies from this pattern.
    async ({}, use) => {
      await use(stackFromEnv());
    },
    { scope: "worker" },
  ],
  owner: [
    async ({ stack }, use) => {
      await use(createOwner(stack, sharedOwner()));
    },
    { scope: "worker" },
  ],
  session: ["signed-in", { option: true }],
  notificationOffer: [false, { option: true }],
  baseURL: async ({ stack }, use) => {
    await use(stack.web);
  },
  storageState: async ({ session, notificationOffer, owner }, use) => {
    const { cookies, origins } =
      session === "signed-in" ? await owner.session() : { cookies: [], origins: [] };
    await use({ cookies, origins: notificationOffer ? [] : origins });
  },
  page: async ({ page }, use) => {
    await use(page);
    // A spec's route may still be answering a request when the test ends; its error then would
    // fail whichever test runs next.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await clearPasswords(page);
  },
  capture: async ({ browser, storageState, stack }, use, info) => {
    await use(
      createCapture(browser, info, {
        baseURL: stack.web,
        serviceWorkers: "block",
        storageState,
      }),
    );
  },
});

export { expect } from "@playwright/test";

/** Resolve the signed-in stack's company IDs before each spec's own setup hooks run. */
export function useDevelopmentBots() {
  let bots: Awaited<ReturnType<typeof developmentBots>>;
  test.beforeAll(async ({ stack, owner }) => {
    bots = await developmentBots(stack, owner);
  });
  return {
    get ada() {
      return bots.ada;
    },
    get bora() {
      return bots.bora;
    },
    get main() {
      return bots.main;
    },
    nameOf(id: string) {
      return bots.nameOf(id);
    },
  };
}
