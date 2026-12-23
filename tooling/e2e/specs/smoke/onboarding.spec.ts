import type { Page, Route } from "@playwright/test";
import { plainLook } from "@novogent/avatar";

import {
  createInvitationToken,
  newCredentials,
  resetAppearance,
  signUp,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The welcome on /welcome and its steps, against the development Hermes. That Hermes is in use (a
// model, ada, bora, their chats and whatever Bots and main-Bot look the maintainer gave it), so it
// reaches the arrival as it is; a new installation (no model, the main Bot alone, never shaped and
// never talked to) is reached by changing the setup answer at the network level. Nothing here changes the development Hermes: the key, the main Bot's new look and
// the Bot list a capture shows are answered at the network level too. Elements are found by id,
// name, role and control type, never by translated text.

const SETUP = /\/rpc\/setup\/state/;
const BOT_LIST = /\/rpc\/bots\/list/;
const ADD_KEY = /\/rpc\/accounts\/addKey/;
const UPDATE = /\/rpc\/botAdmin\/update/;
const BEGIN = /\/rpc\/setup\/begin/;
const START = /\/rpc\/setup\/startOnboarding/;
const MEMORY_KEY = "novogent:welcome";
const SLOW = { timeout: 60_000 };
/** The most Bot faces the arrival shows (`ARRIVAL_FACES` in packages/core); more become a +N. */
const ARRIVAL_FACES = 6;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === "object" && value !== null;

/** An oRPC answer as the RPC link reads it. */
const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });

/** The real answer of `route` with `change` applied to its JSON. */
async function patched(route: Route, change: (json: Json) => void): Promise<void> {
  const response = await route.fetch();
  const body: unknown = await response.json();
  const json = isRecord(body) && isRecord(body.json) ? body.json : null;
  if (!json) return route.fulfill({ response });
  change(json);
  await route.fulfill({ response, body: JSON.stringify({ json }) });
}

/** A Hermes just installed: no model, the main Bot alone as Hermes made it, and nobody has talked to it. */
const asNew = (json: Json) => {
  if (!isRecord(json.main)) throw new Error("Missing main Bot in the setup response.");
  const main = json.main;
  json.main = { ...main, name: main.profileName, hue: null, template: null, description: "" };
  json.model = "missing";
  json.bots = [{ id: main.id, chats: 0 }];
  json.chats = 0;
};

/** Answers the setup state as a new installation; a read made while `held()` stays unanswered. */
function newInstallation(page: Page, held: () => boolean = () => false) {
  return page.route(SETUP, async (route) => {
    if (held()) return;
    await patched(route, asNew);
  });
}

/**
 * This browser has seen the welcome screen and settled its language and look, so /welcome goes
 * straight to what the company is missing.
 */
const seenWelcome = (page: Page) =>
  page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ seen: true, looked: true, skipped: [] })),
    MEMORY_KEY,
  );

const heading = (page: Page) => page.locator("main h1");
const start = (page: Page) => page.locator('main button[name="start"]');
const keyCard = (page: Page) => page.locator('main button[aria-controls="welcome-way-key"]');
const keyField = (page: Page) => page.locator('#welcome-way-key input[type="password"]');
const keySubmit = (page: Page) => page.locator('#welcome-way-key button[type="submit"]');
const startChat = (page: Page) => page.locator('main button[name="start-chat"]');
const purposes = (page: Page) => page.locator('main button[id^="welcome-purpose-"]');
const lookLanguage = (page: Page) => page.locator('main [data-name="language"]');
const botName = (page: Page) => page.locator('main input[name="bot-name"]');
const goOn = (page: Page) => page.locator('main button[name="continue"]');

async function openLook(page: Page): Promise<void> {
  await newInstallation(page);
  await page.goto("/welcome/look");
  await expect(lookLanguage(page)).toBeVisible(SLOW);
}

/** Passes this device's language and look as they are, which the welcome asks once per device. */
async function passLook(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/welcome\/look$/, SLOW);
  await goOn(page).click();
}

async function openWelcome(page: Page): Promise<void> {
  await page.goto("/welcome");
  await expect(start(page)).toBeVisible(SLOW);
  await expect(start(page).locator("xpath=..")).not.toHaveAttribute("inert", "");
}

async function openConnect(page: Page): Promise<void> {
  await newInstallation(page);
  await page.goto("/welcome/connect");
  await expect(keyCard(page)).toBeVisible(SLOW);
}

/** Opens the key card and connects a made-up key the network answers; nothing reaches Hermes. */
async function connectKey(page: Page): Promise<void> {
  if ((await keyCard(page).getAttribute("aria-expanded")) !== "true") await keyCard(page).click();
  await keyField(page).fill("smoke-not-a-key");
  await keySubmit(page).click();
}

/** Saves the main Bot's new look at the network level, answering with the Bot as sent; returns what was sent. */
async function fakeUpdate(page: Page): Promise<Json[]> {
  const saves: Json[] = [];
  await page.route(UPDATE, async (route) => {
    const sent: unknown = route.request().postDataJSON();
    const input = isRecord(sent) && isRecord(sent.json) ? sent.json : {};
    saves.push(input);
    await answer(route, {
      bot: {
        id: input.botId,
        profileName: "default",
        name: input.name,
        description: input.role,
        hue: input.hue,
        template: input.template ?? null,
        section: null,
        model: "novogent-fake-1",
        isDefault: true,
        avatar: plainLook(),
        image: null,
      },
      look: "saved",
    });
  });
  return saves;
}

/** Answers the setup start at the network level, so no turn reaches the development Hermes; returns what was sent. */
async function fakeBegin(page: Page): Promise<unknown[]> {
  const begun: unknown[] = [];
  // The smoke company keeps no setup of its own running: its main Bot answers other specs too.
  await page.route(START, (route) => answer(route, null));
  await page.route(BEGIN, async (route) => {
    begun.push(route.request().postDataJSON());
    await answer(route, { started: true });
  });
  return begun;
}

async function openDone(page: Page): Promise<void> {
  await newInstallation(page);
  await page.route(START, (route) => answer(route, null));
  await fakeUpdate(page);
  await openName(page);
  await goOn(page).click();
  await expect(startChat(page)).toBeVisible(SLOW);
}

/** Opens the main Bot's naming, which starts with the name Novogent suggests. */
async function openName(page: Page): Promise<void> {
  await page.goto("/welcome/done");
  await expect(botName(page)).toHaveValue("Nova", SLOW);
}

async function openPurpose(page: Page) {
  const saves = await fakeUpdate(page);
  const begun = await fakeBegin(page);
  await page.route(SETUP, (route) =>
    patched(route, (json) => {
      asNew(json);
      json.model = "ready";
    }),
  );
  await openName(page);
  await goOn(page).click();
  await expect(purposes(page)).toHaveCount(5, SLOW);
  await expect(heading(page)).toBeFocused();
  expect(saves, "the owner chooses before the main Bot is shaped").toEqual([]);
  expect(begun, "no turn starts before the choice").toEqual([]);
  return { saves, begun };
}

test.describe("a new installation", () => {
  // The look step's choices are the owner's on every device; later specs follow their own browser.
  test.afterAll(async ({ stack, owner }) => {
    await resetAppearance(stack, (await owner.session()).cookies);
  });

  test("the owner chooses how to start a workspace and meets the main Bot", async ({
    page,
    capture,
  }, info) => {
    test.setTimeout(600_000);
    // Phone first: from 900 px the app frame's sidebar sits before the welcome in the tab order.
    await page.setViewportSize({ width: 390, height: 844 });

    await test.step("the welcome", async () => {
      await newInstallation(page);
      await openWelcome(page);
      await expect(heading(page)).toHaveCount(1);
      await page.keyboard.press("Tab");
      await expect(start(page), "Get started is the first stop").toBeFocused();
      await capture("welcome", openWelcome);
    });

    await test.step("under reduced motion everything is in place at once", async () => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/welcome");
      await expect(start(page)).toBeVisible(SLOW);
      await expect(start(page).locator("xpath=..")).not.toHaveAttribute("inert", "", {
        timeout: 1000,
      });
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await test.step("Get started asks for the language and look, which change in place", async () => {
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/welcome\/look$/, SLOW);
      await expect(heading(page), "the step's question takes focus").toBeFocused();
      const shown = await page.evaluate(() => document.documentElement.lang.split("-")[0]);
      expect(shown, "the browser's own language, which Novogent speaks").toBe("en");
      await expect(lookLanguage(page)).toHaveAttribute("data-value", "en");
      await lookLanguage(page).click();
      await page.locator('[role="option"][data-value="tr"]').click();
      await expect(lookLanguage(page)).toHaveAttribute("data-value", "tr");
      await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe("tr");
      await lookLanguage(page).click();
      await page.locator('[role="option"][data-value="en"]').click();
      await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe("en");
      const theme = (value: string) =>
        page.locator(`main label:has(> input[type="radio"][value="${value}"])`);
      await theme("dark").click();
      await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
      await theme("light").click();
      await expect(page.locator("html")).toHaveClass(/(^|\s)light(\s|$)/);
      await capture("look", openLook);
    });

    await test.step("Continue goes to the missing model", async () => {
      await goOn(page).click();
      await expect(page).toHaveURL(/\/welcome\/connect$/, SLOW);
      await expect(heading(page), "the step's question takes focus").toBeFocused();
      await capture("connect", openConnect);
    });

    await test.step("a key Hermes cannot use keeps the step and says what to do", async () => {
      await page.route(ADD_KEY, (route) => answer(route, { verified: true }));
      await connectKey(page);
      await expect(page.locator('main [role="alert"]')).toBeVisible(SLOW);
      await expect(page, "the step stays").toHaveURL(/\/welcome\/connect$/);
      await capture("connect-unusable", async (each) => {
        await each.route(ADD_KEY, (route) => answer(route, { verified: true }));
        await openConnect(each);
        await connectKey(each);
        await expect(each.locator('main [role="alert"]')).toBeVisible(SLOW);
      });
      await capture(
        "connect-checking",
        async (each) => {
          let keySent = false;
          await each.route(ADD_KEY, (route) => {
            keySent = true;
            return answer(route, { verified: true });
          });
          // The reads after the key are held, so the check stays on screen. Counting reads instead
          // would hold the page's own retry of a failed first read.
          await newInstallation(each, () => keySent);
          await each.goto("/welcome/connect");
          await expect(keyCard(each)).toBeVisible(SLOW);
          await connectKey(each);
          await expect(each.locator('main [role="status"]')).toBeVisible(SLOW);
        },
        { ignore: SETUP },
      );
    });

    await test.step("Skip leaves the model for later; the main Bot takes its own look but waits for a model to start", async () => {
      const saves = await fakeUpdate(page);
      const begun = await fakeBegin(page);
      await page.locator('main button[name="skip"]').click();
      await expect(page).toHaveURL(/\/welcome\/done$/, SLOW);
      const memory = await page.evaluate((key) => localStorage.getItem(key), MEMORY_KEY);
      expect(JSON.parse(memory ?? "{}")).toEqual({
        seen: true,
        looked: true,
        skipped: ["connect"],
      });
      await expect(botName(page)).toHaveValue("Nova", SLOW);
      await expect(heading(page)).toBeFocused();
      expect(saves, "the owner names the main Bot before it is shaped").toEqual([]);
      await botName(page).fill(" ");
      await expect(goOn(page), "a Bot needs a name").toBeDisabled();
      await botName(page).fill("Vega");
      await botName(page).press("Enter");
      await expect(heading(page)).toContainText("Vega", SLOW);
      await expect(heading(page)).toBeFocused();
      expect(saves, "the main Bot is saved once, in its own template").toHaveLength(1);
      expect(saves[0]).toMatchObject({ botId: fixtures.main, name: "Vega", template: "main" });
      expect(saves[0]?.soul, "its instructions call it that too").toContain("You are Vega");
      expect(begun, "without a model the setup does not start").toEqual([]);
      await capture("name", async (each) => {
        await newInstallation(each);
        await openName(each);
      });
      await capture("done", openDone);
      await capture("done-look-failed", async (each) => {
        await newInstallation(each);
        await each.route(UPDATE, (route) => route.abort("connectionrefused"));
        await openName(each);
        await goOn(each).click();
        await expect(each.locator("[data-sonner-toast]")).toBeVisible(SLOW);
        await expect(startChat(each), "the owner still goes on to the chat").toBeVisible(SLOW);
      });
    });

    await test.step("skipping the choice opens an empty chat even with a model", async () => {
      const { saves, begun } = await openPurpose(page);
      await capture("purpose", async (each) => {
        await openPurpose(each);
      });
      const started = page.waitForRequest(START);
      await page.locator('main button[name="skip"]').click();
      await expect(startChat(page)).toBeVisible(SLOW);
      expect(saves).toHaveLength(1);
      expect((await started).postDataJSON(), "the Bot still leads the setup").toEqual({
        json: { purpose: null },
      });
      await startChat(page).click();
      await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.main}$`), SLOW);
      expect(begun).toEqual([]);
    });

    await test.step("retry keeps the starting point and never reshapes the main Bot", async () => {
      const { saves, begun } = await openPurpose(page);
      await page.route(BEGIN, (route) => route.abort("connectionrefused"), { times: 1 });
      await page.keyboard.press("Tab");
      await expect(page.locator("#welcome-purpose-personal")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator('main [role="alert"]')).toBeVisible(SLOW);
      await page.locator('main [role="alert"] button').click();
      await expect(startChat(page)).toBeVisible(SLOW);
      expect(saves).toHaveLength(1);
      const language = await page.evaluate(() => document.documentElement.lang.split("-")[0]);
      await expect
        .poll(() => begun, { message: "the main Bot gets the chosen starting point", ...SLOW })
        .toEqual([{ json: { language, purpose: "personal" } }]);
      await startChat(page).click();
      await expect(page, "the main Bot's Bot Chat opens").toHaveURL(
        new RegExp(`/bots/${fixtures.main}$`),
        SLOW,
      );
    });

    unreached(
      info,
      "real-new-installation",
      "the development Hermes is in use; the new installation is its setup answer changed at the network level",
    );
    unreached(
      info,
      "connect-success",
      "a working new service means a real account or key; the move on after a good check is asserted in the core tests (firstMissing)",
    );
    unreached(
      info,
      "connect-local-download",
      "a model on the server is a download of gigabytes; Settings' spec reaches its progress at the network level",
    );
  });

  test("Getting ready waits on Hermes and says what to do when it does not answer", async ({
    capture,
  }, info) => {
    await capture(
      "ready-waiting",
      async (each) => {
        await seenWelcome(each);
        await each.route(SETUP, () => undefined);
        await each.goto("/welcome");
        await expect(each.locator('main [role="status"]')).toBeVisible(SLOW);
      },
      { ignore: SETUP },
    );
    await capture("ready-failed", async (each) => {
      await seenWelcome(each);
      await each.route(SETUP, (route) => route.abort("connectionrefused"));
      await each.goto("/welcome");
      await expect(each.locator('main button[name="retry"]')).toBeVisible(SLOW);
    });
    unreached(
      info,
      "ready-slow",
      "the reassurance shows after 20 s of waiting; held for every capture it would add minutes",
    );
  });
});

test.describe("an installation in use", () => {
  test("the owner is greeted by the Bots already here, then the roster; setup steps step aside", async ({
    page,
    capture,
  }) => {
    test.setTimeout(300_000);
    const setupRead = page.waitForResponse(SETUP);
    await page.goto("/welcome");
    const setup: unknown = await (await setupRead).json();
    const bots =
      isRecord(setup) && isRecord(setup.json) && Array.isArray(setup.json.bots)
        ? setup.json.bots.length
        : 0;
    expect(bots, "the main Bot, ada and bora at least").toBeGreaterThanOrEqual(3);
    await expect(start(page)).toBeVisible(SLOW);
    await start(page).click();
    await passLook(page);
    await expect(page).toHaveURL(/\/welcome\/arrived$/, SLOW);
    await expect(page.locator("main .ng-face"), "a face for every Bot here").toHaveCount(
      Math.min(bots, ARRIVAL_FACES),
    );
    await expect(heading(page)).toBeFocused();

    const openArrived = async (each: Page) => {
      await each.goto("/welcome/arrived");
      await expect(each.locator('main button[name="continue"]')).toBeVisible(SLOW);
    };
    await capture("arrived", openArrived);

    await page.goto("/welcome/connect");
    await expect(page, "a connected model skips the step").toHaveURL(/\/welcome\/arrived$/, SLOW);
    const saves = await fakeUpdate(page);
    await page.goto("/welcome/done");
    await expect(startChat(page)).toBeVisible(SLOW);
    await expect(purposes(page)).toHaveCount(0);
    expect(saves, "the main Bot in use is never reshaped").toEqual([]);
    await page.goto("/welcome");
    await expect(page, "a browser that saw the welcome goes straight on").toHaveURL(
      /\/welcome\/arrived$/,
      SLOW,
    );

    await page.locator('main button[name="continue"]').click();
    await expect(page, "several Bots: the roster").toHaveURL(/\/$/, SLOW);

    // Nine Bots and a long history: the names cut to two and a count, faces to six and a +N.
    await capture("arrived-many", async (each) => {
      const names = ["Atlas", "Ada", "Bora", "Cem", "Defne", "Ece", "Ferda", "Gül", "Hale"];
      const profiles = ["default", "ada", "bora", "cem", "defne", "ece", "ferda", "gul", "hale"];
      const ids = profiles.map(
        (_, index) =>
          [fixtures.main, fixtures.ada, fixtures.bora][index] ??
          `b~${String(index).padStart(32, "0")}`,
      );
      await each.route(SETUP, (route) =>
        patched(route, (json) => {
          json.bots = ids.map((id, index) => ({ id, chats: index === 0 ? 0 : 40 - index }));
          json.chats = 240;
        }),
      );
      await each.route(BOT_LIST, (route) =>
        answer(
          route,
          ids.map((id, index) => ({
            id,
            profileName: profiles[index],
            name: names[index],
            description: "",
            hue: null,
            template: null,
            section: null,
            model: "novogent-fake-1",
            isDefault: index === 0,
            avatar: plainLook(),
            image: null,
          })),
        ),
      );
      await openArrived(each);
      await expect(each.locator("main .ng-face")).toHaveCount(6);
    });
  });
});

test.describe("a member", () => {
  test.use({ session: "signed-out" });

  test("on an installation still being set up sees a note, not steps, and can look around", async ({
    browser,
    owner,
    stack,
    capture,
  }) => {
    test.setTimeout(300_000);
    const { cookies } = await owner.session();
    const token = await createInvitationToken(stack, cookies, "Smoke welcome member");
    const member = await signUp(stack, newCredentials("Smoke welcome member"), token);

    const openWaiting = async (each: Page) => {
      await each.context().addCookies(member);
      await newInstallation(each);
      await seenWelcome(each);
      await each.goto("/welcome");
      await expect(each).toHaveURL(/\/welcome\/waiting$/, SLOW);
      await expect(each.locator('main button[name="look-around"]')).toBeVisible(SLOW);
    };

    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: member, origins: [] },
    });
    try {
      const view = await context.newPage();
      await newInstallation(view);
      await view.goto("/welcome");
      await expect(start(view)).toBeVisible(SLOW);
      await start(view).click();
      await passLook(view);
      await expect(view, "no setup step for a member").toHaveURL(/\/welcome\/waiting$/, SLOW);
      await expect(view.locator("main h1")).toBeFocused();
      await view.goto("/welcome/connect");
      await expect(view, "the model is the owner's to connect").toHaveURL(
        /\/welcome\/waiting$/,
        SLOW,
      );
      await view.goto("/welcome/done");
      await expect(view, "the main Bot is the owner's to shape").toHaveURL(
        /\/welcome\/waiting$/,
        SLOW,
      );
      await view.locator('main button[name="look-around"]').click();
      await expect(view).toHaveURL(/\/$/, SLOW);
      const memory = await view.evaluate((key) => localStorage.getItem(key), MEMORY_KEY);
      expect(JSON.parse(memory ?? "{}")).toEqual({
        seen: true,
        looked: true,
        skipped: ["waiting"],
      });

      // Once the owner is done, the note moves on by itself.
      await view.unroute(SETUP);
      await view.goto("/welcome/waiting");
      await expect(view, "a ready installation needs no note").toHaveURL(/\/$/, SLOW);
    } finally {
      await context.close();
    }

    await capture("waiting", openWaiting);
  });
});
