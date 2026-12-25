import type { Page, Route } from "@playwright/test";

import {
  createInvitationToken,
  newCredentials,
  resetAppearance,
  rpc,
  signIn,
  signUp,
} from "../../src/account.ts";
import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { unreached, type Capture } from "../../src/capture.ts";
import { busy } from "../../src/controls.ts";
import { steerLiveStream } from "../../src/live-socket.ts";
import { checkModelHomes } from "../../src/model-homes.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Settings as the run's owner (the superadmin) and as an invited member, on the development
// Hermes. Nothing here changes the development Hermes: the default model, a disconnect, a key, a
// sign-in and a download are reached up to their confirm or mocked at the network level, so no
// real key, provider page or multi-gigabyte download is ever touched. Elements are found by id,
// role, value and control type, never by translated text.

const OVERVIEW = /\/rpc\/accounts\/overview/;
const WAYS = /\/rpc\/accounts\/ways/;
const SIGN_IN_START = /\/rpc\/accounts\/signInStart/;
const SIGN_IN_POLL = /\/rpc\/accounts\/signInPoll/;
const ADD_KEY = /\/rpc\/accounts\/addKey/;
const SET_BACKUPS = /\/rpc\/accounts\/setBackups/;
const MODEL_OPTIONS = /\/rpc\/models\/options/;
const SERVICE = /\/rpc\/accounts\/service$/;
const SET_PLAN_OVERAGE = /\/rpc\/accounts\/setPlanOverage/;
const LOCAL = /\/rpc\/localModels\/overview/;
const UPDATE = /\/rpc\/settings\/hermesUpdate/;
const UPDATE_RUN = /\/rpc\/settings\/updateHermes/;
const STOP_WORK = /\/rpc\/settings\/stopWorkForHermesUpdate/;
const CANCEL_UPDATE = /\/rpc\/settings\/cancelHermesUpdate/;
const REACH = /\/rpc\/settings\/hermesReach/;
const ACCESS = /\/rpc\/access\/status/;
const BUDGET = /\/rpc\/budget\/state/;

/** An oRPC answer as the RPC link reads it; `meta` marks the fields that are dates. */
const answer = (route: Route, json: unknown, meta?: unknown[]) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(meta ? { json, meta } : { json }),
  });

/** A declared oRPC refusal, which the client turns into an ORPCError with this code. */
const refuse = (route: Route, status: number, code: string) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ json: { defined: true, code, status, message: code } }),
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const dialog = (page: Page) => page.locator("dialog[open]");

/** The workspace opens account controls at the top of the rail and in the phone menu. */
async function openAccount(page: Page): Promise<void> {
  const card = page.locator("[data-account-card]");
  if (await card.isVisible()) return;
  const account = page.locator('[data-menu="company-switcher"]').filter({ visible: true });
  const menu = page.locator("[data-menu-open]").filter({ visible: true });
  // Right after a load neither may be drawn yet; a bare check would pick the menu on a wide window.
  await expect(account.or(menu).first()).toBeVisible({ timeout: 30_000 });
  if (!(await account.isVisible())) await menu.click();
  await account.click();
  await expect(card).toBeVisible();
}
/** Picks a choice in the account card by clicking its visible label, as a person does. */
async function choose(page: Page, value: string): Promise<void> {
  await openAccount(page);
  await page
    .locator(`[data-account-card] label:has(> input[type="radio"][value="${value}"])`)
    .click();
}
/** Moves the account card's text size slider to its smallest or largest size, or back to normal. */
async function chooseSize(page: Page, size: "default" | "largest"): Promise<void> {
  await openAccount(page);
  const slider = page.locator('[data-account-card] [data-slider="text-size"] input');
  if (size === "largest") return slider.press("End");
  await slider.press("Home");
  await slider.press("ArrowRight");
}
/** Picks a language from the account card's list, checking the current one is shown. */
async function chooseLanguage(page: Page, current: string, value: string): Promise<void> {
  await openAccount(page);
  const language = page.locator('[data-account-card] [data-name="language"]');
  await expect(language).toHaveAttribute("data-value", current);
  await language.click();
  await page.locator(`[role="option"][data-value="${value}"]`).click();
  await expect(language).toHaveAttribute("data-value", value);
}

/** Settings' list on a phone and its sections' list on a wide screen both link to About. */
const SETTINGS_OPEN = 'main a[href="/settings/about"]';

async function openSettings(page: Page): Promise<void> {
  await page.goto("/settings");
  await expect(page.locator(SETTINGS_OPEN)).toBeVisible({ timeout: 60_000 });
}

async function openCompany(page: Page): Promise<void> {
  await page.goto("/settings/company");
  await expect(page.locator('main a[href="/bots"]')).toBeVisible({ timeout: 60_000 });
}

async function openModels(page: Page): Promise<void> {
  await page.goto("/settings/models");
  await expect(page.locator("#default-model")).toBeVisible({ timeout: 60_000 });
}

async function openLocal(page: Page): Promise<void> {
  await page.goto("/settings/local-models");
  await expect(page.locator("main li[data-model]").first()).toBeVisible({ timeout: 60_000 });
}

/** A newer Hermes this server updates itself, as Hermes's update check names it. */
const newerHermes = {
  current: "1.0.5",
  available: true,
  behind: 3,
  target: "1.0.6",
  tested: true,
  untested: null,
  way: "here",
  hermesSays: null,
  updating: false,
};

/**
 * Holds the Hermes update check with a fixed answer, so captures never wait on Hermes's source, and
 * refuses an update outright: the stack's Hermes shares its code with the machine's own Hermes.
 */
const fixedUpdate = async (page: Page) => {
  await page.route(UPDATE, (route) => answer(route, newerHermes));
  await page.route(UPDATE_RUN, (route) => route.abort("blockedbyclient"));
};

test("the owner sets theme, text size and language; they follow to another tab and another device, and hold after a reload", async ({
  page,
  capture,
  browser,
  owner,
  stack,
}) => {
  try {
    await setAppearance(page, capture, async (theme) => {
      // Another device signed in as the owner opens in the owner's theme.
      const device = await browser.newContext({
        storageState: await owner.session(),
        colorScheme: "light",
      });
      try {
        const away = await device.newPage();
        await away.goto(`${stack.web}/settings`);
        await expect(away.locator("html"), "another device takes the account's theme").toHaveClass(
          new RegExp(`(^|\\s)${theme}(\\s|$)`),
          { timeout: 30_000 },
        );
      } finally {
        await device.close();
      }
    });
  } finally {
    // The choices are the owner's on every device; later tests follow their own browser again.
    for (const each of page.context().pages()) await each.goto("about:blank");
    await resetAppearance(stack, (await owner.session()).cookies);
  }
});

/** Resolves once the person's appearance was saved in their account. */
const saved = (page: Page) =>
  page.waitForResponse(
    (response) => response.url().includes("/rpc/settings/setAppearance") && response.ok(),
  );

async function setAppearance(
  page: Page,
  capture: Capture,
  onAnotherDevice: (theme: string) => Promise<void>,
): Promise<void> {
  await openSettings(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  for (const row of [
    "/settings/profile",
    "/settings/company",
    "/settings/models",
    "/settings/server",
    "/settings/about",
  ]) {
    await expect(page.locator(`main a[href="${row}"]`), `Settings links to ${row}`).toBeVisible();
  }
  await capture("settings", openSettings);

  const html = page.locator("html");
  await page.emulateMedia({ colorScheme: "light" });
  const dark = saved(page);
  await choose(page, "dark");
  await expect(html).toHaveClass(/(^|\s)dark(\s|$)/);
  await dark;
  await onAnotherDevice("dark");
  const other = await page.context().newPage();
  await openSettings(other);
  await expect(other.locator("html"), "a second tab opens in the chosen theme").toHaveClass(
    /(^|\s)dark(\s|$)/,
  );

  // Keyboard: arrows move between the choices of a group.
  await openAccount(page);
  await page.locator('[data-account-card] input[type="radio"][value="dark"]').focus();
  await page.keyboard.press("ArrowLeft");
  await expect(html).toHaveClass(/(^|\s)light(\s|$)/);
  await expect(other.locator("html"), "the other tab follows").toHaveClass(/(^|\s)light(\s|$)/);
  await choose(page, "system");

  const largest = saved(page);
  await chooseSize(page, "largest");
  await expect(html).toHaveAttribute("style", /font-size: 130%/);
  await expect(other.locator("html"), "the text size follows too").toHaveAttribute(
    "style",
    /font-size: 130%/,
  );
  await largest;
  await page.reload();
  await expect(page.locator(SETTINGS_OPEN)).toBeVisible({ timeout: 60_000 });
  await expect(html, "the text size holds after a reload").toHaveAttribute(
    "style",
    /font-size: 130%/,
  );
  // A phone opens the account card from the menu of a tab page, so the size is chosen at the home.
  await capture("settings-largest-text", async (each) => {
    await each.goto("/");
    await chooseSize(each, "largest");
    await openSettings(each);
  });
  await chooseSize(page, "default");
  await expect(html).not.toHaveAttribute("style", /font-size/);

  const start = (await html.getAttribute("lang")) ?? "en";
  const next = start === "tr" ? "en" : "tr";
  const language = saved(page);
  await chooseLanguage(page, start, next);
  await expect(html).toHaveAttribute("lang", next);
  await language;
  await page.reload();
  await expect(html, "the language holds after a reload").toHaveAttribute("lang", next);
  await chooseLanguage(page, next, start);
  await expect(html).toHaveAttribute("lang", start);
}

test("Models keeps the selected computer when its local engine is unavailable", async ({
  page,
  stack,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkModelHomes(page, stack, fixtures);
});

test("the models screen lists the services; the default model, a backup, a disconnect and a new service stop at their choice", async ({
  page,
  capture,
}, info) => {
  await openModels(page);
  const fake = page.locator("#service-novogent-fake");
  await expect(fake, "the development Hermes's model server is listed").toBeVisible();
  await capture("models", openModels);

  await page.locator("#default-model").click();
  await expect(dialog(page)).toBeVisible();
  await expect(
    dialog(page).locator('[data-model-option][aria-checked="true"]').first(),
    "the main Bot's model is marked",
  ).toBeVisible({ timeout: 60_000 });
  await capture("models-default-picker", async (each) => {
    await openModels(each);
    await each.locator("#default-model").click();
    await expect(
      dialog(each).locator('[data-model-option][aria-checked="true"]').first(),
    ).toBeVisible({ timeout: 60_000 });
  });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  // Nothing is saved: the backup is answered at the network level.
  let backupsSent: unknown = null;
  await page.route(SET_BACKUPS, async (route) => {
    backupsSent = route.request().postDataJSON();
    await answer(route, { ok: true });
  });
  await page.locator("#add-backup").click();
  const offered = dialog(page).locator("[data-model-option]");
  await expect(offered.first(), "connected models are offered as backups").toBeVisible({
    timeout: 60_000,
  });
  await capture("models-backup-picker", async (each) => {
    await openModels(each);
    await each.locator("#add-backup").click();
    await expect(dialog(each).locator("[data-model-option]").first()).toBeVisible({
      timeout: 60_000,
    });
  });
  await offered.first().click();
  await expect(dialog(page)).toHaveCount(0);
  expect(JSON.stringify(backupsSent), "the picked model is sent as the first backup").toContain(
    '"models":[{',
  );
  await page.unroute(SET_BACKUPS);

  const openService = async (each: Page) => {
    await openModels(each);
    await each.locator("#service-novogent-fake").click();
    await expect(dialog(each).locator("#service-disconnect")).toBeVisible({ timeout: 30_000 });
  };
  await openService(page);
  await capture("models-service", openService);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  // A service on a Claude plan says what a used-up plan does; the choice is answered at the
  // network level, and the plan is the fake model's row with that choice added.
  const onPlan = async (each: Page) => {
    await each.route(SERVICE, async (route) => {
      const response = await route.fetch();
      const body: unknown = await response.json();
      if (!isRecord(body) || !isRecord(body.json)) return route.fulfill({ response });
      body.json.overage = "stop";
      return route.fulfill({ response, json: body });
    });
    await openService(each);
    await expect(dialog(each).locator('#service-overage input[value="stop"]')).toBeChecked();
  };
  await onPlan(page);
  await capture("models-service-plan", onPlan);
  let overageSent: unknown = null;
  await page.route(SET_PLAN_OVERAGE, async (route) => {
    overageSent = route.request().postDataJSON();
    await answer(route, { ok: true });
  });
  await dialog(page).locator('#service-overage label:has(input[value="keepGoing"])').click();
  await expect.poll(() => JSON.stringify(overageSent)).toContain('"overage":"keepGoing"');
  await page.unroute(SET_PLAN_OVERAGE);
  await page.unroute(SERVICE);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await openService(page);

  await dialog(page).locator("#service-disconnect").click();
  await expect(dialog(page).locator("#service-disconnect")).toHaveCount(0);
  await expect(dialog(page), "the disconnect asks first").toBeVisible();
  await capture("models-disconnect-confirm", async (each) => {
    await openService(each);
    await dialog(each).locator("#service-disconnect").click();
    await expect(dialog(each)).toBeVisible();
  });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(fake, "nothing was disconnected").toBeVisible();

  await page.locator("#add-service").click();
  await expect(dialog(page).locator("#way-account")).toBeVisible();
  await capture("models-add-service", async (each) => {
    await openModels(each);
    await each.locator("#add-service").click();
    await expect(dialog(each).locator("#way-account")).toBeVisible();
  });
  await page.keyboard.press("Escape");

  unreached(
    info,
    "models-pictures",
    "the development Hermes has no picture service set up, so the switch is hidden; it appears once a service that draws is connected",
  );
});

/**
 * The fake model's service answers as a plan with a session and a week. The development Hermes
 * holds no subscription; the mapping from Hermes's answer is tested in packages/api.
 */
const onSubscription = (each: Page) =>
  each.route(OVERVIEW, async (route) => {
    const response = await route.fetch();
    const body: unknown = await response.json();
    const overview = isRecord(body) && isRecord(body.json) ? body.json : null;
    const services = Array.isArray(overview?.services) ? overview.services : [];
    const at = services.findIndex((each) => isRecord(each) && each.id === "novogent-fake");
    const service: unknown = services[at];
    if (!isRecord(service)) return route.fulfill({ response });
    const window = (period: string, left: number, hours: number) => ({
      period,
      family: null,
      label: period,
      left,
      resetsAt: new Date(Date.now() + hours * 3_600_000).toISOString(),
    });
    service.plan = [window("session", 62, 3), window("week", 12, 80)];
    const meta = isRecord(body) && Array.isArray(body.meta) ? body.meta : [];
    await answer(route, overview, [
      ...meta,
      [1, "services", at, "plan", 0, "resetsAt"],
      [1, "services", at, "plan", 1, "resetsAt"],
    ]);
  });

test("a plan's used and remaining limits show in Models, in Usage and in the workspace panel, which opens them", async ({
  page,
  capture,
  browser,
  storageState,
  stack,
}) => {
  const meter = (within: Page | ReturnType<Page["locator"]>) =>
    within.locator('[data-plan-limits] [data-plan-service="novogent-fake"]');
  const scan = async () => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const found = await scanAccessibility(page);
      expect(found, describeViolations(found)).toEqual([]);
    }
  };
  await onSubscription(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/company/usage");
  await expect(meter(page)).toContainText("62", { timeout: 60_000 });

  await expect(page.locator("nav[data-rail] [data-palette-open]")).toBeVisible();
  await page.locator('[data-menu="company-switcher"]').click();
  const panel = page.locator("[data-account-card]");
  await expect(meter(panel), "one row an account, with its tightest window").toHaveCount(1);
  await expect(meter(panel)).toContainText("12");
  await expect(meter(panel)).not.toContainText("62");
  await scan();
  await meter(panel).locator("a").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings\/models\?service=novogent-fake$/);
  await expect(panel).toHaveCount(0);
  await expect(dialog(page).locator("#service-disconnect")).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  for (const figure of ["62", "38", "12", "88"])
    await expect(meter(page.locator("main"))).toContainText(figure);
  await scan();
  await capture("models-plan-limits", async (each) => {
    await onSubscription(each);
    await openModels(each);
    await expect(meter(each)).toBeVisible();
  });
  await capture("workspace-plan-limits", async (each) => {
    await onSubscription(each);
    await each.goto("/");
    if ((each.viewportSize()?.width ?? 0) < 900)
      await each.locator("header [data-menu-open]").click();
    await each.locator('[data-menu="company-switcher"]').click();
    await expect(meter(each.locator("[data-account-card]"))).toBeVisible();
  });

  // German's long reset time and "Einstellungen" must not take the room of a name. The browser
  // speaks it: a language chosen in the app stays with the account and reaches the later tests.
  const german = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState,
    locale: "de-DE",
    viewport: { width: 1280, height: 800 },
  });
  try {
    const each = await german.newPage();
    await onSubscription(each);
    await each.goto("/");
    await each.locator('[data-menu="company-switcher"]').click({ timeout: 60_000 });
    const card = each.locator("[data-account-card]");
    const settings = card.locator('a[href="/settings"] span');
    await expect(settings).toHaveText("Einstellungen");
    for (const words of [meter(card).locator("[data-plan-name]"), settings]) {
      await expect(words).toBeVisible();
      expect(await words.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThan(1);
    }
  } finally {
    await german.close();
  }
});

/**
 * The main Bot's service answers as one whose sign-in expired, as Hermes lists it: its models are
 * gone but the one the Bot is on. The development Hermes has no plan sign-in to let lapse.
 */
const expireSignIn = (each: Page) =>
  each.route(MODEL_OPTIONS, async (route) => {
    const response = await route.fetch();
    const body: unknown = await response.json();
    const options = isRecord(body) && isRecord(body.json) ? body.json : null;
    const current = isRecord(options?.current) ? options.current : null;
    if (!options || !current || !Array.isArray(options.groups)) return route.fulfill({ response });
    for (const group of options.groups) {
      if (!isRecord(group) || group.service !== current.service) continue;
      if (!Array.isArray(group.models)) continue;
      group.signInExpired = true;
      group.models = group.models.filter((model) => isRecord(model) && model.id === current.model);
    }
    await answer(
      route,
      options,
      isRecord(body) && Array.isArray(body.meta) ? body.meta : undefined,
    );
  });

test("a Bot on a service whose sign-in expired keeps its model ticked, and the owner signs in again from the list", async ({
  page,
  capture,
}) => {
  const openExpired = async (each: Page) => {
    await expireSignIn(each);
    await openModels(each);
    await each.locator("#default-model").click();
    await expect(dialog(each).locator('a[href*="/settings/models?service="]')).toBeVisible({
      timeout: 60_000,
    });
  };
  await openExpired(page);
  const ticked = dialog(page).locator('[data-model-option][aria-checked="true"]');
  await expect(ticked, "the Bot's model still shows as its choice").toHaveCount(1);
  await expect(ticked, "nothing on an expired service can be picked").toBeDisabled();
  await capture("models-sign-in-expired", openExpired);

  await dialog(page).locator('a[href*="/settings/models?service="]').click();
  await expect(page).toHaveURL(/\/settings\/models\?service=/);
  await expect(dialog(page), "the picker gives way to the service's sheet").toHaveCount(1);
  await expect(dialog(page).locator("#service-disconnect")).toBeVisible({ timeout: 30_000 });
});

test("a sign-in shows its code and waits, an expired code offers a new one, and a refused key says why", async ({
  page,
  capture,
}) => {
  const expiresAt = new Date(Date.now() + 14 * 60_000).toISOString();
  const code = async (each: Page) => {
    await each.route(SIGN_IN_START, (route) =>
      answer(
        route,
        {
          session: "smoke-session-1",
          code: "WXYZ-1234",
          url: "https://example.invalid/device",
          expiresAt,
        },
        [[1, "expiresAt"]],
      ),
    );
    // Hermes holds a poll open until the sign-in changes; here it never does.
    await each.route(SIGN_IN_POLL, () => undefined);
    await openModels(each);
    await each.locator("#add-service").click();
    await dialog(each).locator('#way-account button[type="submit"]').click();
    await expect(dialog(each).locator("#sign-in-code")).toHaveText("WXYZ-1234");
  };
  await code(page);
  await expect(dialog(page).locator('a[href="https://example.invalid/device"]')).toBeVisible();
  await capture("models-sign-in-code", code, { ignore: SIGN_IN_POLL });

  const expired = async (each: Page) => {
    await each.route(SIGN_IN_START, (route) =>
      answer(
        route,
        {
          session: "smoke-session-2",
          code: "ABCD-5678",
          url: "https://example.invalid/device",
          expiresAt,
        },
        [[1, "expiresAt"]],
      ),
    );
    await each.route(SIGN_IN_POLL, (route) => answer(route, { state: "expired" }));
    await openModels(each);
    await each.locator("#add-service").click();
    await dialog(each).locator('#way-account button[type="submit"]').click();
    await expect(dialog(each).locator('#way-account [role="alert"]')).toBeVisible();
  };
  await page.unroute(SIGN_IN_START);
  await page.unroute(SIGN_IN_POLL);
  await expired(page);
  await capture("models-sign-in-expired", expired);

  const rejected = async (each: Page) => {
    await each.route(ADD_KEY, (route) => refuse(route, 422, "KEY_REJECTED"));
    await openModels(each);
    await each.locator("#add-service").click();
    await dialog(each).locator('[aria-controls="way-key"]').click();
    const key = dialog(each).locator('#way-key input[type="password"]');
    await key.fill("not-a-real-key");
    await key.press("Enter");
    await expect(dialog(each).locator('#way-key [role="alert"]')).toBeVisible();
    await expect(key, "the field stays filled for a fix").toHaveValue("not-a-real-key");
  };
  await rejected(page);
  await capture("models-key-rejected", rejected);
});

test("the models screen shows its loading, failure and empty states, and a retry recovers", async ({
  page,
  capture,
}) => {
  await capture(
    "models-loading",
    async (each) => {
      await each.route(OVERVIEW, () => undefined);
      await each.goto("/settings/models");
      await expect(busy(each)).toBeVisible();
    },
    { ignore: OVERVIEW },
  );

  const fail = async (each: Page) => {
    await each.route(OVERVIEW, (route) => route.abort("connectionrefused"));
    await each.goto("/settings/models");
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  };
  await fail(page);
  await capture("models-error", fail);
  await page.unroute(OVERVIEW);
  await page.locator('main [role="alert"] button').click();
  await expect(page.locator("#default-model")).toBeVisible({ timeout: 60_000 });

  await capture("models-empty", async (each) => {
    await each.route(OVERVIEW, (route) =>
      answer(route, {
        defaultModel: null,
        services: [],
        backups: { models: [], waitOutShortLimits: false },
        pictures: { available: false, on: false, via: null },
        canChange: true,
      }),
    );
    await each.route(WAYS, () => undefined);
    await each.goto("/settings/models");
    await expect(each.locator("main button.bg-accent")).toBeVisible();
  });
});

test("models on this computer show the machine and the catalog; a download stops at its confirm, and one under way shows its progress", async ({
  page,
  capture,
}, info) => {
  await openLocal(page);
  await capture("local-models", openLocal);

  const fitting = page.locator('main li[data-model]:has(button[data-action="download"])').first();
  await fitting.locator('button[data-action="download"]').click();
  await expect(dialog(page)).toBeVisible();
  await capture("local-models-confirm", async (each) => {
    await openLocal(each);
    await each
      .locator('main li[data-model]:has(button[data-action="download"])')
      .first()
      .locator('button[data-action="download"]')
      .click();
    await expect(dialog(each)).toBeVisible();
  });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  // A download under way, from the real catalog with one job added at the network level.
  const downloading = async (each: Page) => {
    await each.route(LOCAL, async (route) => {
      // The page asks again every few seconds while a job runs, so one ask can still be on its
      // way when the page closes; its answer is then nobody's.
      const response = await route.fetch().catch(() => null);
      const body: unknown = response ? await response.json().catch(() => null) : null;
      if (!response || body === null) return;
      const json = isRecord(body) && isRecord(body.json) ? body.json : null;
      if (!json || !Array.isArray(json.models))
        return route.fulfill({ response }).catch(() => undefined);
      const models = json.models.filter(isRecord);
      const model = models.find((m) => m.fits === true) ?? models[0];
      json.jobs = [
        {
          id: "smoke-job-1",
          kind: "download",
          modelId: typeof model?.id === "string" ? model.id : null,
          status: "running",
          doneBytes: 6_400_000_000,
          totalBytes: 17_000_000_000,
          etaSeconds: 760,
          canPause: true,
          canResume: false,
          error: null,
          startedAt: null,
        },
      ];
      await route.fulfill({ response, body: JSON.stringify({ json }) }).catch(() => undefined);
    });
    await each.goto("/settings/local-models");
    await expect(each.locator('main [role="progressbar"]')).toBeVisible({ timeout: 60_000 });
  };
  await downloading(page);
  await capture("local-models-downloading", downloading);

  unreached(
    info,
    "local-models-real-download",
    "a real download is the person's choice and gigabytes large; the spec reaches the confirm and a job added at the network level",
  );
});

test("the server and about screens read Hermes's status, and members see models read-only", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}, info) => {
  await fixedUpdate(page);
  const openServer = async (each: Page) => {
    await fixedUpdate(each);
    await each.goto("/settings/server");
    await expect(each.locator("#hermes-update-start")).toBeVisible({ timeout: 60_000 });
    // `pnpm dev:setup-hermes` links Novogent's Hermes plugin into the development home and enables it.
    await expect(each.locator("#novogent-plugin [data-plugin-version]")).toHaveText(
      /^\d+\.\d+\.\d+$/,
      {
        timeout: 30_000,
      },
    );
  };
  await openServer(page);
  await capture("server", openServer);
  const openPairing = async (each: Page) => {
    await each.locator("#pair-machine").click();
    await expect(each.locator("#machine-label")).toBeVisible();
    await expect(each.locator("#issue-machine-code")).toBeDisabled();
  };
  await openPairing(page);
  await capture("server-machine-pairing", async (each) => {
    await openServer(each);
    await openPairing(each);
  });
  await page.locator("#machine-label").fill("Studio");
  await page.locator("#issue-machine-code").click();
  await expect(page.locator("#machine-code")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#machine-code")).toHaveCount(0);

  const openAbout = async (each: Page) => {
    await each.goto("/settings/about");
    await expect(each.locator("main svg").first(), "Novogent's mark").toBeVisible();
    await expect(each.locator("main li span.bg-success")).toBeVisible({ timeout: 60_000 });
  };
  await openAbout(page);
  await capture("about", openAbout);
  unreached(
    info,
    "server-pressure",
    "memory and disk pressure come from the machine the smoke stack runs on, which is not under pressure",
  );
  unreached(
    info,
    "server-plugin-off",
    "the development home always runs Novogent's Hermes plugin; a Hermes without it is covered by packages/hermes/src/novogent-plugin.test.ts",
  );

  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke settings member");
  const member = await signUp(stack, newCredentials("Smoke settings member"), token);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openCompany(view);
    await expect(
      view.locator('main a[href="/people"]'),
      "a member is not offered People",
    ).toHaveCount(0);
    await view.goto("/settings/server");
    await expect(view.locator("#novogent-plugin")).toBeVisible({ timeout: 60_000 });
    await expect(view.locator("#hermes-machines")).toHaveCount(0);
    await view.goto("/settings/models");
    await expect(view.locator("#service-novogent-fake")).toBeVisible({ timeout: 60_000 });
    await expect(
      view.locator("#default-model"),
      "a member cannot pick the default model",
    ).toHaveCount(0);
    await expect(view.locator("#add-service"), "a member cannot add a service").toHaveCount(0);
    await expect(view.locator("#add-backup"), "a member cannot add a backup").toHaveCount(0);
    await view.locator("#service-novogent-fake").click();
    await expect(
      view.locator("dialog[open] section h3").first(),
      "a member reads a service's details",
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      view.locator(
        'dialog[open] #service-disconnect, dialog[open] [data-action="remove-credential"]',
      ),
      "a member cannot disconnect a service or remove its key",
    ).toHaveCount(0);
    await view.keyboard.press("Escape");
    // The pictures row appears only when a connected service can draw; a member sees its switch off-limits.
    await expect(
      view.locator('main [role="switch"]:not([disabled])'),
      "a member cannot turn a setting on or off",
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
  unreached(
    info,
    "models-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
});

const AUDIT = /\/rpc\/settings\/securityAudit$/;
const AUDIT_RUN = /\/rpc\/settings\/runSecurityAudit/;
const AUDIT_AT = Date.parse("2026-12-17T09:30:00Z");
const ISSUES = /\/rpc\/settings\/configIssues$/;
const LEAVE_CODEX = /\/rpc\/settings\/leaveCodex$/;
const FIX_PROBLEM = /\/rpc\/settings\/fixProblem$/;

test("the server's health: logs narrowed by log, level and words, settings problems and the security check", async ({
  page,
  capture,
}) => {
  // The audit sends the package list to OSV.dev, so the spec answers it at the network level.
  const found = {
    state: "done",
    at: AUDIT_AT,
    components: 105,
    findings: [
      {
        severity: "critical",
        package: "requests",
        version: "2.0.0",
        id: "GHSA-smok-e000-0001",
        source: "venv",
        summary: "Requests leaks the proxy password",
        fixedIn: ["2.31.0"],
      },
    ],
  };
  let audited = false;
  await page.route(AUDIT, (route) =>
    answer(route, audited ? found : { state: "done", at: AUDIT_AT, components: 105, findings: [] }),
  );
  await page.route(AUDIT_RUN, (route) => {
    audited = true;
    return answer(route, { state: "running", at: Date.now() });
  });
  await page.goto("/settings/server");
  const check = page.locator("#security-audit");
  await expect(check).toContainText("105", { timeout: 60_000 });
  await expect(
    page.getByText(/Hermes finds nothing wrong|Hermes hiçbir Bot’un ayarlarında sorun bulmuyor/),
    "the development home's settings have no problem Hermes reports",
  ).toBeVisible({ timeout: 30_000 });
  await check.locator('[data-audit="run"]').click();
  await expect(page.getByText("GHSA-smok-e000-0001")).toBeVisible({ timeout: 30_000 });
  await capture("server-health", async (each) => {
    await each.route(AUDIT, (route) => answer(route, found));
    await each.goto("/settings/server");
    await expect(each.getByText("GHSA-smok-e000-0001")).toBeVisible({ timeout: 60_000 });
  });

  // No Bot of the development home runs in Codex, so the spec answers for one that does.
  const inCodex = { inCodex: [fixtures.ada], issues: [] };
  await page.route(ISSUES, (route) => answer(route, inCodex));
  await page.route(LEAVE_CODEX, (route) => answer(route, { inCodex: [], issues: [] }));
  await page.goto("/settings/server");
  const codex = page.locator(`[id="in-codex-${fixtures.ada}"]`);
  await expect(codex).toContainText("Codex", { timeout: 60_000 });
  await capture("server-health-in-codex", async (each) => {
    await each.route(AUDIT, (route) => answer(route, found));
    await each.route(ISSUES, (route) => answer(route, inCodex));
    await each.goto("/settings/server");
    await expect(each.locator(`[id="in-codex-${fixtures.ada}"]`)).toBeVisible({ timeout: 60_000 });
  });
  await codex.getByRole("button", { name: /Use Hermes|Hermes’i kullan/ }).click();
  await expect(codex, "the Bot is off the list once Hermes answers for it").toHaveCount(0);

  // The development home's settings have no problem either, so the spec answers with two.
  const zone = {
    botId: fixtures.ada,
    id: "1".repeat(32),
    severity: "warning",
    message: "timezone 'Europe/Nowhere' is not a valid IANA zone name",
    hint: "Use an IANA zone name",
    kind: "timezone",
    key: "timezone",
    now: "Europe/Nowhere",
    next: "",
    fixable: true,
  };
  const servers = {
    botId: fixtures.ada,
    id: "2".repeat(32),
    severity: "error",
    message: "custom_providers[0] is missing 'base_url' field",
    hint: null,
    kind: "servers",
    key: null,
    now: null,
    next: null,
    fixable: false,
  };
  const wrong = { inCodex: [], issues: [zone, servers] };
  await page.unroute(ISSUES);
  await page.route(ISSUES, (route) => answer(route, wrong));
  await page.route(FIX_PROBLEM, (route) =>
    answer(route, { entry: null, left: { inCodex: [], issues: [servers] } }),
  );
  await page.goto("/settings/server");
  const zoneRow = page.locator('[data-problem="timezone"]');
  await expect(zoneRow).toContainText("Europe/Nowhere", { timeout: 60_000 });
  const serverRow = page.locator('[data-problem="servers"]');
  await expect(serverRow.locator('[data-problem-action="ask"]')).toBeVisible();
  await expect(
    serverRow.getByText("custom_providers[0]"),
    "Hermes's own words stay behind Details",
  ).toBeHidden();
  await serverRow.locator("summary").click();
  await expect(serverRow.getByText("custom_providers[0]")).toBeVisible();
  await capture("server-health-problems", async (each) => {
    await each.route(AUDIT, (route) => answer(route, found));
    await each.route(ISSUES, (route) => answer(route, wrong));
    await each.goto("/settings/server");
    await expect(each.locator('[data-problem="timezone"]')).toBeVisible({ timeout: 60_000 });
  });
  await zoneRow.locator('[data-problem-action="fix"]').click();
  await expect(zoneRow, "a repaired problem leaves the list").toHaveCount(0);
  await expect(serverRow).toBeVisible();

  await page.locator("#server-logs").click();
  await expect(page).toHaveURL(/\/settings\/logs$/);
  const lines = page.getByRole("region", { name: /Log lines|Günlük satırları/ });
  await expect(lines, "the main Bot's errors log, newest last").toBeVisible({ timeout: 60_000 });
  await page.locator('input[type="radio"][value="error"]').check({ force: true });
  const search = page.locator('input[name="search"]');
  await search.fill("no such words in any log zzq");
  await expect(page.getByText(/No lines match|Eşleşen satır yok/)).toBeVisible({ timeout: 30_000 });
  await search.fill("");
  await page.locator('[data-name="source"]').click();
  await page.locator('[role="option"][data-value="server"]').click();
  await expect(
    page.getByText(/isn’t installed as a service here|hizmet olarak kurulu değil/),
    "the smoke stack's server runs from no installation",
  ).toBeVisible({ timeout: 30_000 });
  await capture("server-logs", async (each) => {
    await each.goto("/settings/logs");
    await expect(each.getByRole("region", { name: /Log lines|Günlük satırları/ })).toBeVisible({
      timeout: 60_000,
    });
  });
});

const KEEP_AWAKE = /\/rpc\/settings\/keepAwake$/;
const awakeRow = (page: Page, mode: string) =>
  page.locator(`#keep-awake label:has(input[value="${mode}"])`);

test("the owner keeps the computer awake while Bots work, always or never, and a container says it does not apply", async ({
  page,
  capture,
}) => {
  await page.goto("/settings/server");
  await expect(
    page.locator('#keep-awake input[value="working"]'),
    "a new installation keeps the computer awake while Bots work",
  ).toBeChecked({ timeout: 60_000 });
  // A Bot may still finish what an earlier spec gave it, which keeps the computer awake until then.
  await expect(page.locator("#keep-awake")).toContainText(
    /Not kept awake now|Şu an uyanık tutulmuyor/,
    { timeout: 120_000 },
  );
  await capture("keep-awake", async (each) => {
    await each.goto("/settings/server");
    await expect(each.locator('#keep-awake input[value="working"]')).toBeChecked({
      timeout: 60_000,
    });
  });

  // The smoke stack's server runs on this computer, so "always" holds it awake at once.
  await awakeRow(page, "always").click();
  await expect(page.locator('#keep-awake input[value="always"]')).toBeChecked();
  await expect(page.locator("#keep-awake")).toContainText(/Kept awake now|Şu an uyanık tutuluyor/, {
    timeout: 30_000,
  });
  await page.reload();
  await expect(page.locator('#keep-awake input[value="always"]'), "the choice holds").toBeChecked({
    timeout: 60_000,
  });
  await awakeRow(page, "off").click();
  await expect(page.locator("#keep-awake")).toContainText(
    /Not kept awake now|Şu an uyanık tutulmuyor/,
    {
      timeout: 30_000,
    },
  );
  await awakeRow(page, "working").click();
  await expect(page.locator('#keep-awake input[value="working"]')).toBeChecked();

  const inContainer = (each: Page) =>
    each.route(KEEP_AWAKE, (route) =>
      answer(route, { mode: "working", applies: false, holding: false }),
    );
  await inContainer(page);
  await page.goto("/settings/server");
  await expect(page.getByText(/runs in a container here|bir kapsayıcıda çalışıyor/)).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator("#keep-awake")).toHaveCount(0);
  await capture("keep-awake-container", async (each) => {
    await inContainer(each);
    await each.goto("/settings/server");
    await expect(each.getByText(/runs in a container here|bir kapsayıcıda çalışıyor/)).toBeVisible({
      timeout: 60_000,
    });
  });
});

/** The server says it reaches no Hermes, as one whose gateway service an older Hermes left does. */
const cannotReach = (each: Page) =>
  each.route(/\/rpc\/settings\/hermesReach/, (route) =>
    answer(route, {
      reachable: false,
      reason: "gateway inaccessible: service_identity_unverified",
      repairable: true,
      repairing: false,
    }),
  );

test("an owner whose server can't reach Hermes goes from the home to its repair, which runs on the server", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await cannotReach(page);
  await steerLiveStream(page, "live.watch", "refuse");
  await page.goto("/");
  const link = page.locator("[data-hermes-repair-link]").filter({ visible: true }).first();
  await expect(link).toBeVisible({ timeout: 60_000 });
  await link.click();
  await expect(page).toHaveURL(/\/settings\/server$/);
  const card = page.locator("#hermes-offline");
  await expect(card.locator("details summary")).toBeVisible({ timeout: 60_000 });
  // The real repair runs on the stack's scratch installation, whose separate Hermes home lies in
  // the run's folder; that installation carries no Novogent plugin, so it stops and says why.
  await card.locator("#hermes-repair").click();
  await expect(card.locator('[data-ending="failed"]')).toBeVisible({ timeout: 120_000 });
  await expect(card.locator('li[data-tone="step"]').first()).toBeVisible();
  await expect(card.locator('li[data-tone="fail"]')).toBeVisible();

  const openRepair = async (each: Page) => {
    await cannotReach(each);
    await each.goto("/settings/server");
    await expect(each.locator("#hermes-offline details summary")).toBeVisible({
      timeout: 60_000,
    });
  };
  await capture("server-hermes-offline", openRepair);
});

/** An oRPC event stream as the RPC link reads it; it ends after its last event. */
const stream = (route: Route, events: readonly unknown[]) =>
  route.fulfill({
    status: 200,
    contentType: "text/event-stream",
    body: events.map((json) => `event: message\ndata: ${JSON.stringify({ json })}\n\n`).join(""),
  });

const waitingForWork = {
  type: "progress",
  phase: "waiting",
  lines: ["Checking for updates", "Waiting up to 300s for in-flight turns to finish"],
  get working() {
    return [fixtures.main];
  },
  waitLeftS: 300,
  canCancel: true,
  canStopWork: true,
};

/**
 * Settings, Server with Hermes's update scripted at the network: the check answers `check`, and
 * each follow of the update gets the next events of `runs` (the last ones repeat), as the server
 * streams them. Nothing reaches the stack's Hermes, whose code the machine's own Hermes shares.
 */
async function scriptUpdate(
  each: Page,
  check: () => Record<string, unknown>,
  runs: () => readonly unknown[],
) {
  await each.route(UPDATE, (route) => answer(route, check()));
  await each.route(UPDATE_RUN, (route) => stream(route, runs()));
  await each.route(REACH, (route) =>
    answer(route, { reachable: true, reason: null, repairable: true, repairing: false }),
  );
}

test("the owner updates Hermes from Settings: it waits for the Bots' work, which can be stopped, and ends on the new version; a failed update offers the repair", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let check: Record<string, unknown> = newerHermes;
  let runs: readonly unknown[] = [waitingForWork];
  const asked: unknown[] = [];
  page.on("request", (request) => {
    if (UPDATE_RUN.test(request.url())) asked.push(request.postDataJSON());
  });
  await scriptUpdate(
    page,
    () => check,
    () => runs,
  );
  let stopped = 0;
  await page.route(STOP_WORK, (route) => {
    stopped += 1;
    return answer(route, { ok: true });
  });
  await page.route(CANCEL_UPDATE, (route) => answer(route, { ok: true }));

  await page.goto("/settings/server");
  const start = page.locator("#hermes-update-start");
  await expect(start).toBeVisible({ timeout: 60_000 });
  check = { ...newerHermes, updating: true };
  await start.click();
  const panel = page.locator("#hermes-update");
  await expect(panel.locator("#hermes-update-stop-work")).toBeVisible({ timeout: 30_000 });
  await expect(panel.locator("#hermes-update-cancel")).toBeVisible();
  await expect(start, "an update under way offers no second one").toHaveCount(0);
  expect(asked[0], "the press starts the update").toMatchObject({ json: { start: true } });
  // The stream ends after each scripted state; the page follows again without starting another.
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBeGreaterThan(1);
  expect(asked.at(-1)).toMatchObject({ json: { start: false } });

  await panel.locator("#hermes-update-stop-work").click();
  await expect.poll(() => stopped).toBe(1);
  runs = [
    {
      ...waitingForWork,
      phase: "updating",
      working: [],
      waitLeftS: null,
      canCancel: false,
      canStopWork: false,
    },
    { type: "done", version: "1.0.6", note: null, restarts: true },
  ];
  check = { ...newerHermes, current: "1.0.6", available: false, behind: null };
  const done = panel.locator('[data-update-ending="done"]');
  await expect(
    done,
    "the page waits out Novogent's restart and names the new version",
  ).toContainText("1.0.6", { timeout: 60_000 });
  await expect(page.locator("#hermes-update-start")).toHaveCount(0);

  const failed = { type: "failed", problem: "failed", message: "Local changes block the update." };
  const openFailed = async (each: Page) => {
    await scriptUpdate(
      each,
      () => ({ ...newerHermes, updating: true }),
      () => [failed],
    );
    await each.goto("/settings/server");
    await expect(each.locator('[data-update-ending="failed"]')).toBeVisible({ timeout: 60_000 });
    await expect(
      each.locator("#hermes-update-repair"),
      "a failed update offers the repair",
    ).toBeVisible();
    await expect(each.locator("#hermes-update details pre")).toHaveText(failed.message);
  };
  await openFailed(page);

  const openWaiting = async (each: Page) => {
    await scriptUpdate(
      each,
      () => ({ ...newerHermes, updating: true }),
      () => [waitingForWork],
    );
    await each.goto("/settings/server");
    await expect(each.locator("#hermes-update-stop-work")).toBeVisible({ timeout: 60_000 });
  };
  await capture("server-hermes-update-waiting", openWaiting);
  await capture("server-hermes-update-failed", openFailed);
});

test("a Hermes this Novogent was not tested with is no ordinary update, and one already installed names what it affects", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const asked: unknown[] = [];
  page.on("request", (request) => {
    if (UPDATE_RUN.test(request.url())) asked.push(request.postDataJSON());
  });
  const open = async (each: Page) => {
    await scriptUpdate(
      each,
      () => ({
        ...newerHermes,
        current: "1.0.9",
        target: "1.2.0",
        tested: false,
        untested: { checked: true, affected: [{ part: "groups", calls: ["groups.send"] }] },
      }),
      () => [{ type: "failed", problem: "refused", message: "Not now." }],
    );
    await each.goto("/settings/server");
    await expect(each.locator("#hermes-update-untested")).toBeVisible({ timeout: 60_000 });
    await expect(each.locator('[data-hermes-ahead="affected"]')).toBeVisible();
  };
  await open(page);
  await expect(page.getByText("1.2.0")).toBeVisible();
  await page.locator("#hermes-update-start").click();
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(asked[0], "the press accepts the untested version").toMatchObject({
    json: { start: true, untested: true },
  });
  await capture("server-hermes-untested", open);
});

test("the company's colour fills its tile on the rail for everyone, from a swatch or typed as hex or rgb, and only the owner picks it", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openCompany(page);
  const rail = page.locator("[data-rail]");
  const picker = page.locator("[data-company-colour-picker]");
  const before = (await rail.getAttribute("data-company-colour")) ?? "";
  const swatches = picker.getByRole("radio");
  await swatches.and(page.locator('[aria-checked="false"]')).first().click();
  await expect(rail).not.toHaveAttribute("data-company-colour", before);
  await expect(swatches.and(page.locator('[aria-checked="true"]'))).toHaveCount(1);

  const typed = picker.locator('input[name="custom-colour-text"]');
  await typed.fill("rgb(300, 0, 0)");
  await typed.press("Enter");
  await expect(
    picker.getByRole("alert"),
    "a colour it cannot read says how to write one",
  ).toBeVisible();
  await typed.fill("rgb(14, 165, 233)");
  await typed.press("Enter");
  await expect(rail).toHaveAttribute("data-company-colour", "#0ea5e9");
  await expect(rail.locator("[data-company-tile]"), "the tile wears it exactly").toHaveCSS(
    "background-color",
    "rgb(14, 165, 233)",
  );
  await expect(rail, "the rail itself stays on the frame's black").toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(typed, "Enter keeps the field in focus").toBeFocused();
  await expect(typed).toHaveValue("#0ea5e9");
  await expect(
    swatches.and(page.locator('[aria-checked="true"]')),
    "a colour of its own checks no swatch",
  ).toHaveCount(0);
  await page.reload();
  await expect(rail, "the colour holds after a reload").toHaveAttribute(
    "data-company-colour",
    "#0ea5e9",
    { timeout: 60_000 },
  );

  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke colour member");
  const member = await signUp(stack, newCredentials("Smoke colour member"), token);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    viewport: { width: 1280, height: 800 },
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openCompany(view);
    await expect(view.locator("[data-rail]"), "a member sees the company's colour").toHaveAttribute(
      "data-company-colour",
      "#0ea5e9",
    );
    await expect(
      view.locator("[data-company-colour-picker]"),
      "only the owner picks it",
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("the owner names the company, and the rail and the Company page call it by that name", async ({
  page,
  owner,
  stack,
}) => {
  const name = `Smoke Coffee ${Date.now()}`;
  await page.setViewportSize({ width: 1280, height: 800 });
  await openCompany(page);
  const form = page.locator("[data-company-name]");
  const field = form.locator('input[name="company-name"]');
  await field.fill(`  ${name} `);
  await expect(form.locator('button[type="submit"]')).toBeEnabled();
  await field.press("Enter");
  await expect(page.locator("[data-rail]"), "the rail's company row names it").toContainText(name, {
    timeout: 30_000,
  });
  await expect(field, "the saved name is trimmed").toHaveValue(name);
  await expect(form.locator('button[type="submit"]')).toBeDisabled();
  try {
    await page.goto("/company");
    await expect(page.locator("main"), "the page's intro names it").toContainText(name, {
      timeout: 60_000,
    });
  } finally {
    await rpc(stack, "company/setName", { name: null }, (await owner.session()).cookies);
  }
});

/** A file as a person picks it: an SVG, which the app draws and sends as pixels. */
const svgFile = (name: string, width: number, height: number) => ({
  name,
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#0ea5e9"/><circle cx="${width / 2}" cy="${height / 2}" r="${height / 3}" fill="#f59e0b"/></svg>`,
  ),
});
const RASTER = /^data:image\/(webp|png|jpeg);base64,/;

test("the owner gives the company a logo that marks the rail and the tab for everyone, and takes it away", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openCompany(page);
    const choice = page.locator('[data-picture-choice="company-logo"]');
    const file = choice.locator('input[type="file"]');
    const railLogo = page.locator("[data-rail] img[data-company-logo]");
    await file.setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hi"),
    });
    await expect(
      choice.getByRole("alert"),
      "a file that is no picture says what to pick",
    ).toBeVisible();
    await expect(railLogo).toHaveCount(0);

    await file.setInputFiles(svgFile("logo.svg", 96, 48));
    await expect(railLogo, "the rail wears it, drawn as pixels").toHaveAttribute("src", RASTER);
    const [mark, chats] = await Promise.all([
      railLogo.boundingBox(),
      page.locator('[data-rail-link="chats"]').boundingBox(),
    ]);
    expect(
      mark && chats && mark.y + mark.height < chats.y,
      "in a browser it heads the rail, over Chats",
    ).toBe(true);
    await expect(choice.getByRole("alert")).toHaveCount(0);
    await expect(choice.locator("img[data-company-logo]")).toHaveAttribute("src", RASTER);
    await expect(
      page.locator("head link[data-company-favicon]"),
      "the tab wears it",
    ).toHaveAttribute("href", RASTER);
    await expect(
      page.locator('head link[rel~="icon"]:not([data-company-favicon])'),
      "Novogent's own icons step aside",
    ).toHaveCount(0);
    await page.reload();
    await expect(railLogo, "it holds after a reload").toHaveAttribute("src", RASTER, {
      timeout: 60_000,
    });
    await capture("settings-company-logo", async (each) => {
      await openCompany(each);
      await expect(each.locator('[data-picture-choice="company-logo"] img')).toBeVisible();
    });

    const token = await createInvitationToken(stack, cookies, "Smoke logo member");
    const member = await signUp(stack, newCredentials("Smoke logo member"), token);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      viewport: { width: 1280, height: 800 },
      storageState: { cookies: member, origins: [] },
    });
    try {
      const view = await context.newPage();
      await openCompany(view);
      await expect(
        view.locator("[data-rail] img[data-company-logo]"),
        "a member sees the logo",
      ).toHaveAttribute("src", RASTER);
      await expect(
        view.locator('[data-picture-choice="company-logo"]'),
        "only the owner picks it",
      ).toHaveCount(0);
    } finally {
      await context.close();
    }

    await choice.locator('[data-action="company-logo-remove"]').click();
    await expect(railLogo, "taken away, Novogent's mark comes back").toHaveCount(0);
    await expect(page.locator("[data-rail] [data-novogent-mark]")).toBeVisible();
    await expect(page.locator("head link[data-company-favicon]")).toHaveCount(0);
  } finally {
    await rpc(stack, "company/setLogo", { logo: null }, cookies).catch(() => undefined);
  }
});

test("a person sets their picture and name in their profile, and the workspace menu and the organization chart show them", async ({
  browser,
  owner,
  stack,
  capture,
}) => {
  // An account of its own, so the run's owner keeps the name and face other specs look for.
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke profile member");
  const credentials = newCredentials("Smoke profile member");
  const member = await signUp(stack, credentials, token);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    viewport: { width: 1280, height: 800 },
    storageState: { cookies: member, origins: [] },
  });
  try {
    const page = await context.newPage();
    await openSettings(page);
    const account = page.locator('[data-account-card] a[data-account="profile"]');
    await openAccount(page);
    await expect(account).toContainText(credentials.name);
    await expect(account).toContainText(credentials.email);
    await account.click();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(account).toHaveCount(0);

    const choice = page.locator('[data-picture-choice="profile-picture"]');
    await choice.locator('input[type="file"]').setInputFiles(svgFile("face.svg", 200, 120));
    await openAccount(page);
    await expect(
      account.locator("img[data-person-picture]"),
      "the workspace menu shows the picture instead of the initial",
    ).toHaveAttribute("src", RASTER);
    await expect(page.locator("[data-rail] img[data-person-picture]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(account).toHaveCount(0);
    await expect(choice.locator("img[data-person-picture]")).toHaveAttribute("src", RASTER);

    const renamed = `Smoke renamed ${credentials.email.slice(0, 6)}`;
    const name = page.locator('main input[name="name"]');
    await expect(name).toHaveValue(credentials.name);
    await name.fill("   ");
    await expect(
      page.locator('main form button[type="submit"]'),
      "a blank name is not saved",
    ).toBeDisabled();
    await name.fill(renamed);
    await name.press("Enter");
    await openAccount(page);
    await expect(account, "the workspace menu shows the new name").toContainText(renamed);
    await page.keyboard.press("Escape");
    await expect(account).toHaveCount(0);

    await page.goto("/company/organization");
    const row = page.locator('[data-member^="person:"]').filter({ hasText: renamed });
    await expect(
      row.locator("img[data-person-picture]"),
      "the chart shows the face",
    ).toHaveAttribute("src", RASTER, { timeout: 60_000 });

    await openSettings(page);
    await page.locator('main a[href="/settings/profile"]').click();
    await expect(choice.locator("img[data-person-picture]")).toBeVisible({ timeout: 60_000 });
    await choice.locator('[data-action="profile-picture-remove"]').click();
    await openAccount(page);
    await expect(
      account.locator("img[data-person-picture]"),
      "removed, the initial comes back",
    ).toHaveCount(0);
    await expect(account.getByText("S", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(account).toHaveCount(0);
  } finally {
    await context.close();
  }
  await capture("profile", async (each) => {
    await each.goto("/settings/profile");
    await expect(each.locator('main input[name="name"]')).toBeVisible({ timeout: 60_000 });
  });
});

test("signing out ends this session and opens the sign-in", async ({ browser, owner, stack }) => {
  // A session of its own: the shared one stays signed in for every other spec.
  const cookies = await signIn(stack, owner);
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies, origins: [] },
  });
  try {
    const page = await context.newPage();
    await page.goto("/settings/profile");
    await page.locator("#settings-sign-out").click();
    await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
    await page.goto("/settings");
    await expect(page, "the ended session no longer opens Settings").toHaveURL(/\/login/);
  } finally {
    await context.close();
  }
});

test("a picker in a sheet stays open when the press is held a moment, and the sheet stays too", async ({
  page,
}) => {
  await openModels(page);
  await page.locator("#add-service").click();
  await page.locator('button[aria-controls="way-key"]').click();
  const field = page.locator("#key-service");
  const box = await field.boundingBox();
  if (!box) throw new Error("The service picker is not on screen.");
  // A person's press: the list opens on the way down and the release lands on the list's layer.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await page.mouse.up();
  const options = page.locator(
    `[id="${await field.getAttribute("aria-controls")}"] [role="option"]`,
  );
  const second = await options.nth(1).getAttribute("data-value");
  await options.nth(1).click();
  await expect(field).toHaveAttribute("data-value", second ?? "");
  await expect(page.locator("dialog[open] #way-key")).toBeVisible();
});

test("a read that fails is said with a retry, never as a missing right or as endless loading", async ({
  page,
}) => {
  const broken = (route: Route) => refuse(route, 500, "INTERNAL_SERVER_ERROR");
  await page.route(ACCESS, broken);
  await page.goto("/people");
  const retry = page.locator('main [role="alert"] button');
  await expect(retry).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#people-forbidden")).toHaveCount(0);
  // Pages that only leave an owner's part out have the failure told over them.
  await expect(page.locator("[data-sonner-toast] button[data-action]").first()).toBeVisible();
  await page.unroute(ACCESS, broken);
  await retry.click();
  await expect(page.locator("[data-invite]")).toBeVisible({ timeout: 60_000 });

  await page.route(BUDGET, broken);
  await page.goto("/company");
  const tile = page.locator("#company-budget");
  await expect(tile).toBeVisible({ timeout: 60_000 });
  await expect(tile.locator(".animate-pulse")).toHaveCount(0, { timeout: 60_000 });
});

test("the parts of a settings page arrive together and do not push each other down", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { shift: number };
    seen.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        seen.shift += (entry as PerformanceEntry & { value: number }).value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  for (const path of ["/settings/company", "/settings/transfer", "/settings/profile"]) {
    await page.goto(path);
    await expect(page.locator("main section").last()).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1_000);
    const shift = await page.evaluate(() => (window as unknown as { shift: number }).shift);
    // 0.1 is the largest total a reader does not notice (Core Web Vitals, "good").
    expect(shift, path).toBeLessThan(0.1);
  }
});
