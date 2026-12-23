import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { expectWritten, settleChat } from "../../src/chat.ts";
import { choose } from "../../src/controls.ts";
import { browserKeys, fakePushManager, pushService } from "../../src/push.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Notifications as the run's owner on the development Hermes. Chromium under test has no vendor
// push service, so each page's PushManager hands out a subscription whose address is a push
// service this spec runs on 127.0.0.1 (the server takes loopback push addresses in development
// only). The server's real Web Push sender encrypts and signs each note for it; the spec decrypts
// it with the subscription's private key. No real push service and no real person is reached.

// The test pages run the app's real service worker; captures cannot (the harness blocks them).
test.use({ serviceWorkers: "allow", notificationOffer: true });

const deviceSwitch = (page: Page) => page.locator('#notifications-device [role="switch"]');
const note = (page: Page) => page.locator("#notifications-note");

/** Whether a note is about one of these Bots: a routine of another Bot may end at any time. */
const isAbout = (payload: unknown, ...bots: string[]): boolean =>
  typeof payload === "object" &&
  payload !== null &&
  "tag" in payload &&
  bots.some((bot) => payload.tag === `novogent-bot-${bot}`);

async function openSettings(page: Page): Promise<void> {
  await page.goto("/settings/notifications");
  await expect(page.locator("#notifications-device, #notifications-unavailable")).toBeVisible({
    timeout: 60_000,
  });
}

/** Turns notifications on in Settings, as a person does, and waits for the choices that follow. */
async function turnOn(page: Page): Promise<void> {
  await openSettings(page);
  // A later page of the same browser finds them on already, and a click would turn them off.
  if ((await deviceSwitch(page).getAttribute("aria-checked")) !== "true") {
    await deviceSwitch(page).click();
  }
  await expect(deviceSwitch(page)).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
  await expect(page.locator("#notifications-hide")).toBeVisible({ timeout: 30_000 });
}

async function say(page: Page, bot: string, text: string): Promise<void> {
  await page.goto(`/bots/${bot}`);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(text);
  // The composer clears before the server takes the message; leaving the page sooner drops it.
  const taken = page.waitForResponse(
    (response) => /\/rpc\/bots\/send/.test(response.url()) && response.ok(),
    { timeout: 30_000 },
  );
  await composer.press("Enter");
  await taken;
  await expectWritten(composer, "", { message: "the message was sent" });
}

test("turned on in Settings, this browser gets a finished reply from the server, encrypted and signed", async ({
  page,
  capture,
}, info) => {
  test.setTimeout(300_000);
  const service = await pushService();
  const browser = browserKeys();
  try {
    await page.context().grantPermissions(["notifications"]);
    await fakePushManager(page, service.endpoint, browser.keys);
    // A turn left running in bora's chat would end first and be the note this browser gets.
    await settleChat(page, fixtures.bora);

    await openSettings(page);
    await expect(deviceSwitch(page)).toHaveAttribute("aria-checked", "false");
    await expect(note(page)).toHaveAttribute("data-state", "off");
    await capture("settings-off", openSettings);

    await turnOn(page);
    await expect(note(page)).toHaveAttribute("data-state", "on");
    await expect(page.locator('[id^="notifications-device-"]')).toHaveCount(1);
    // A test note reaches this browser while the person is on the page.
    const test = page.locator("#notifications-test");
    await test.getByRole("button").click();
    await expect(test.locator('[data-state="sent"]')).toBeVisible({ timeout: 30_000 });
    expect(
      service.received.map((each) => browser.open(each.body)),
      "the test note arrived",
    ).toContainEqual(
      expect.objectContaining({ tag: "novogent-test", href: "/settings/notifications" }),
    );
    // Keyboard: the hidden-text switch takes Space, and goes back the same way.
    const hide = page.locator('#notifications-hide [role="switch"]');
    await hide.focus();
    await page.keyboard.press("Space");
    await expect(hide).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Space");
    await expect(hide).toHaveAttribute("aria-checked", "false");

    // A long reply in bora's chat; the person moves on to Settings while it is written, so the
    // server tells this browser when it ends.
    const before = service.received.length;
    const arrived = () =>
      service.received
        .slice(before)
        .filter((each) => isAbout(browser.open(each.body), fixtures.bora));
    await say(
      page,
      fixtures.bora,
      `Notify check ${randomBytes(3).toString("hex")} [[scenario: long]]`,
    );
    await openSettings(page);
    await expect
      .poll(() => arrived().length, { timeout: 120_000, message: "a push arrives" })
      .toBeGreaterThan(0);
    const push = arrived().at(-1);
    expect(push?.headers["content-encoding"]).toBe("aes128gcm");
    expect(push?.headers.ttl).toBe("86400");
    expect(push?.headers.urgency).toBe("high");
    expect(String(push?.headers.authorization)).toMatch(
      /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/,
    );
    const payload = browser.open(push?.body ?? Buffer.alloc(0));
    expect(payload).toMatchObject({
      title: expect.any(String),
      body: "A long reply",
      href: expect.stringMatching(new RegExp(`^/bots/${fixtures.bora}\\?row=\\d+$`)),
      tag: `novogent-bot-${fixtures.bora}`,
    });
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("href" in payload) ||
      !("device" in payload) ||
      typeof payload.href !== "string" ||
      typeof payload.device !== "string"
    )
      throw new Error("Unbound push");
    const { href, device } = payload;

    await capture("settings-on", async (each) => {
      await each.context().grantPermissions(["notifications"]);
      await fakePushManager(each, service.endpoint, browser.keys, true);
      await turnOn(each);
    });

    // A tap on the note: the worker keeps the page it asks for, and the app, opening at its start
    // page as a home-screen app on iOS may, takes it there and lands on the reply itself.
    await say(page, fixtures.bora, `After the note ${randomBytes(3).toString("hex")}`);
    await page.evaluate(
      async ({ target, device }) => {
        const cache = await caches.open("novogent-opening-v2");
        await cache.put(
          "/novogent-opening",
          new Response(JSON.stringify({ id: "tap-1", href: target, device, at: Date.now() })),
        );
      },
      { target: href, device },
    );
    await page.goto("/");
    await expect(page, "the chat opens, and the address lets the row go").toHaveURL(
      new RegExp(`/bots/${fixtures.bora}$`),
      { timeout: 30_000 },
    );
    await expect(
      page.locator('[role="log"] [data-entry]:focus'),
      "the reply the note was about takes the focus, not the chat's last message",
    ).toContainText("A long reply", { timeout: 30_000 });
    await openSettings(page);
    await deviceSwitch(page).click();
    await expect(deviceSwitch(page)).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
  } finally {
    await service.close();
  }
  unreached(
    info,
    "push-shown",
    "showing a delivered push and its click run in the service worker after a vendor push service delivers it, which a test browser has none of; the page the click keeps is opened above as the app opens it",
  );
});

test("a reply in a topic is told with the topic to open, wherever else the person is", async ({
  page,
  stack,
  owner,
}) => {
  test.setTimeout(300_000);
  const service = await pushService();
  const browser = browserKeys();
  const { cookies } = await owner.session();
  const topic = (await rpc(stack, "topics/create", { botId: fixtures.ada }, cookies)) as {
    id: string;
  };
  try {
    await page.context().grantPermissions(["notifications"]);
    await fakePushManager(page, service.endpoint, browser.keys);
    await turnOn(page);
    const text = `Topic check ${randomBytes(3).toString("hex")} [[scenario: long]]`;
    await rpc(stack, "bots/send", { botId: fixtures.ada, topic: topic.id, text }, cookies, 60_000);
    await expect
      .poll(() => service.received.map((each) => browser.open(each.body)), { timeout: 120_000 })
      .toContainEqual(
        expect.objectContaining({
          tag: `novogent-topic-${fixtures.ada}-${topic.id}`,
          href: expect.stringContaining(`/bots/${fixtures.ada}?topic=${topic.id}`),
        }),
      );
    await deviceSwitch(page).click();
    await expect(deviceSwitch(page)).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
  } finally {
    await service.close();
    await rpc(
      stack,
      "topics/archive",
      { botId: fixtures.ada, topic: topic.id, archived: true },
      cookies,
    );
  }
});

test("each choice changes what reaches the person's browsers: hidden text, quiet hours, a Bot and a device turned off", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  test.setTimeout(480_000);
  const mine = await pushService();
  const theirs = await pushService();
  const myKeys = browserKeys();
  const theirKeys = browserKeys();
  const cookies = (await owner.session()).cookies;
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: await owner.session(),
  });
  const payloads = (service: typeof mine, keys: typeof myKeys, from: number) =>
    service.received
      .slice(from)
      .map((push) => keys.open(push.body) as Record<string, unknown>)
      .filter((payload) => isAbout(payload, fixtures.ada, fixtures.bora));
  // A note goes to the browsers the person is at; both stay open on Settings, so both are.
  const send = (botId: string, text: string) =>
    rpc(stack, "bots/send", { botId, text }, cookies, 60_000);
  try {
    await context.grantPermissions(["notifications"]);
    const other = await context.newPage();
    await fakePushManager(other, theirs.endpoint, theirKeys.keys, true);
    await turnOn(other);

    await page.context().grantPermissions(["notifications"]);
    await fakePushManager(page, mine.endpoint, myKeys.keys);
    await settleChat(page, fixtures.bora);
    await settleChat(page, fixtures.ada);
    await turnOn(page);
    await expect(page.locator('[id^="notifications-device-"]')).toHaveCount(2, { timeout: 30_000 });

    // Hidden text: both browsers hear that bora replied, and not what it said.
    const hide = page.locator('#notifications-hide [role="switch"]');
    await hide.click();
    await expect(hide).toHaveAttribute("aria-checked", "true");
    const start = { mine: mine.received.length, theirs: theirs.received.length };
    const secret = `Hidden check ${randomBytes(3).toString("hex")}`;
    await send(fixtures.bora, secret);
    await expect
      .poll(() => payloads(mine, myKeys, start.mine).length, { timeout: 120_000 })
      .toBeGreaterThan(0);
    await expect
      .poll(() => payloads(theirs, theirKeys, start.theirs).length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    for (const payload of [
      ...payloads(mine, myKeys, start.mine),
      ...payloads(theirs, theirKeys, start.theirs),
    ]) {
      expect(payload).toMatchObject({ body: "Sent a reply", tag: `novogent-bot-${fixtures.bora}` });
      expect(JSON.stringify(payload)).not.toContain(secret);
      expect(payload).not.toHaveProperty("silent");
    }

    // The other browser turned off on its page, bora on the Bots page, hidden text off, quiet
    // hours around now.
    await hide.click();
    await expect(hide).toHaveAttribute("aria-checked", "false");
    const deviceRows = page.locator('[id^="notifications-device-"]');
    await expect(deviceRows).toHaveCount(2);
    const current = deviceRows.filter({ hasText: "This device" });
    await expect(current).toHaveCount(1);
    await deviceRows.filter({ hasNotText: "This device" }).click();
    const otherSwitch = page.locator('#device-notifications-on [role="switch"]');
    await expect(otherSwitch).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
    await otherSwitch.click();
    await expect(otherSwitch).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
    await openSettings(page);
    await page.locator("#notifications-bots").click();
    const bora = page.locator(`[id="notifications-level-${fixtures.bora}"]`);
    await choose(page, bora, "off");
    await expect(bora).toHaveAttribute("data-value", "off", { timeout: 30_000 });
    // The browser runs in this machine's zone, which the person then reads in.
    const clock = new Date();
    const minute = clock.getHours() * 60 + clock.getMinutes();
    await rpc(
      stack,
      "notifications/update",
      {
        quietHours: { start: (minute + 1380) % 1440, end: (minute + 60) % 1440 },
      },
      cookies,
    );
    await openSettings(page);
    await expect(page.locator("#notifications-quiet [role='switch']")).toHaveAttribute(
      "aria-checked",
      "true",
      { timeout: 30_000 },
    );
    await page.locator("#notifications-bots").click();
    await expect(bora).toHaveAttribute("data-value", "off", { timeout: 30_000 });

    const next = { mine: mine.received.length, theirs: theirs.received.length };
    const muted = `Muted check ${randomBytes(3).toString("hex")}`;
    await send(fixtures.bora, muted);
    const quiet = `Quiet check ${randomBytes(3).toString("hex")}`;
    await send(fixtures.ada, quiet);
    await expect
      .poll(() => payloads(mine, myKeys, next.mine), { timeout: 120_000 })
      .toEqual([
        expect.objectContaining({
          tag: `novogent-bot-${fixtures.ada}`,
          body: `Fake reply: ${quiet}`,
          silent: true,
        }),
      ]);
    await expect
      .poll(
        async () =>
          JSON.stringify(
            await rpc(stack, "bots/history", { botId: fixtures.bora, limit: 20 }, cookies).catch(
              () => "",
            ),
          ).includes(`Fake reply: ${muted}`),
        { timeout: 60_000 },
      )
      .toBe(true);
    await page.waitForTimeout(3_000);
    expect(
      payloads(mine, myKeys, next.mine).map((payload) => payload.tag),
      "bora, turned off, sent nothing",
    ).toEqual([`novogent-bot-${fixtures.ada}`]);
    expect(
      theirs.received.slice(next.theirs),
      "the browser turned off got nothing, of any Bot",
    ).toEqual([]);

    // This browser gets its own Bot choices, a copy of the person's, then hears no other Bot.
    await openSettings(page);
    await current.click();
    const own = page.locator('#device-notifications-own [role="switch"]');
    await expect(own).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
    await own.click();
    await expect(own).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
    await expect(
      page.locator(`[id="device-notifications-level-${fixtures.bora}"]`),
    ).toHaveAttribute("data-value", "off", { timeout: 30_000 });
    const others = page.locator("#device-notifications-others-level");
    await choose(page, others, "off");
    await expect(others).toHaveAttribute("data-value", "off", { timeout: 30_000 });
    const after = mine.received.length;
    const unheard = `Own choices check ${randomBytes(3).toString("hex")}`;
    await send(fixtures.ada, unheard);
    await expect
      .poll(
        async () =>
          JSON.stringify(
            await rpc(stack, "bots/history", { botId: fixtures.ada, limit: 20 }, cookies).catch(
              () => "",
            ),
          ).includes(`Fake reply: ${unheard}`),
        { timeout: 60_000 },
      )
      .toBe(true);
    await page.waitForTimeout(3_000);
    expect(
      mine.received.slice(after),
      "ada is off on this browser alone, and so is every other Bot",
    ).toEqual([]);
  } finally {
    await rpc(
      stack,
      "notifications/update",
      { hideContent: false, quietHours: null },
      cookies,
    ).catch(() => undefined);
    await rpc(stack, "notifications/setBot", { botId: fixtures.bora, level: "all" }, cookies).catch(
      () => undefined,
    );
    await rpc(stack, "notifications/setBotDefault", { level: "all" }, cookies).catch(
      () => undefined,
    );
    const overview = (await rpc(stack, "notifications/overview", {}, cookies).catch(
      () => null,
    )) as {
      devices?: { id: string }[];
    } | null;
    for (const device of overview?.devices ?? [])
      await rpc(stack, "notifications/remove", { device: device.id }, cookies).catch(
        () => undefined,
      );
    await context.close();
    await mine.close();
    await theirs.close();
  }
});

test("Settings says why a browser cannot get notifications, and what to do", async ({
  page,
  capture,
}) => {
  const blocked = async (each: Page) => {
    await each.addInitScript(() => {
      Object.defineProperty(Notification, "permission", { get: () => "denied" });
    });
    await openSettings(each);
    await expect(note(each)).toHaveAttribute("data-state", "blocked");
  };
  await blocked(page);
  await expect(deviceSwitch(page)).toBeDisabled();
  await capture("settings-blocked", blocked);

  const iphone = async (each: Page) => {
    await each.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", {
        get: () =>
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      });
      Reflect.deleteProperty(window, "PushManager");
    });
    await openSettings(each);
    await expect(each.locator("#notifications-unavailable")).toHaveAttribute(
      "data-reason",
      "home-screen",
    );
  };
  await capture("settings-home-screen", iphone);

  const insecure = await page.context().newPage();
  await insecure.addInitScript(() => {
    Object.defineProperty(window, "isSecureContext", { get: () => false });
  });
  await openSettings(insecure);
  await expect(insecure.locator("#notifications-unavailable")).toHaveAttribute(
    "data-reason",
    "insecure",
  );
  await insecure.close();
});

test("turning on fails visibly when the push service refuses or the server is out of reach", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  await page.context().grantPermissions(["notifications"]);
  await page.addInitScript(() => {
    Object.defineProperty(PushManager.prototype, "subscribe", {
      configurable: true,
      value: async () => {
        throw new DOMException("Registration failed - push service error", "AbortError");
      },
    });
    Object.defineProperty(PushManager.prototype, "getSubscription", {
      configurable: true,
      value: async () => null,
    });
  });
  await openSettings(page);
  await deviceSwitch(page).click();
  await expect(note(page)).toHaveAttribute("data-state", "no-push", { timeout: 30_000 });
  await expect(deviceSwitch(page)).toHaveAttribute("aria-checked", "false");

  // The refused request is the page's own: without a service worker in between, a route sees it.
  const service = await pushService();
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: await owner.session(),
  });
  try {
    await context.grantPermissions(["notifications"]);
    const other = await context.newPage();
    await fakePushManager(other, service.endpoint, browserKeys().keys, true);
    await other.route(/\/rpc\/notifications\/register/, (route) => route.abort());
    await openSettings(other);
    await deviceSwitch(other).click();
    await expect(note(other)).toHaveAttribute("data-state", "unreachable", { timeout: 30_000 });
  } finally {
    await context.close();
    await service.close();
  }
});

test("a Bot's page sets how much it tells, and the choice is kept", async ({ page, capture }) => {
  const level = (each: Page) => each.locator("#bot-notifications-level");
  const open = async (each: Page) => {
    await each.goto(`/bots/${fixtures.ada}/about`);
    await expect(level(each)).toBeEnabled({ timeout: 60_000 });
  };
  await open(page);
  await expect(level(page)).toHaveAttribute("data-value", "all");
  // The choice shows at once; a reload before the save lands would cut it off.
  const saved = page.waitForResponse(/\/rpc\/notifications\/setBot/);
  await choose(page, level(page), "needs");
  await expect(level(page)).toHaveAttribute("data-value", "needs");
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(level(page)).toBeEnabled({ timeout: 60_000 });
  await expect(level(page)).toHaveAttribute("data-value", "needs");
  await capture("bot-page-needs", open);
  await choose(page, level(page), "all");
  await expect(level(page)).toHaveAttribute("data-value", "all");
});

test("another Bot starting to wait shows a toast that opens its chat", async ({
  page,
  owner,
  stack,
}) => {
  test.setTimeout(180_000);
  try {
    await page.goto(`/bots/${fixtures.ada}`);
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    // The fake model opens bora's question within a second, so the person must already be in ada's
    // chat when bora is asked. A second tab cannot ask: two tabs' live streams fill the browser's
    // six connections to a plain-http server, and the second tab's requests never leave.
    const { cookies } = await owner.session();
    await rpc(
      stack,
      "bots/send",
      { botId: fixtures.bora, text: "Pick a cover [[scenario: question]]" },
      cookies,
    );
    const toast = page.locator("[data-sonner-toast]").filter({ has: page.locator("button") });
    await expect(toast).toBeVisible({ timeout: 60_000 });
    await toast.locator("button").last().click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}$`));
  } finally {
    await settleChat(page, fixtures.bora);
  }
});

test("after the first reply lands, the app offers notifications once", async ({ capture }) => {
  test.setTimeout(300_000);
  await capture("offer", async (each) => {
    await say(each, fixtures.ada, `Offer check ${randomBytes(3).toString("hex")}`);
    // On to the Bot's page inside the app: the offer belongs to the frame, whatever page is open.
    const about = each.locator(`header a[href$="/bots/${fixtures.ada}/about"]`);
    await expect(about).toBeVisible({ timeout: 30_000 });
    await about.click({ timeout: 30_000 });
    await expect(each).toHaveURL(new RegExp(`/bots/${fixtures.ada}/about$`));
    await expect(each.locator('section[role="dialog"] button[name="allow"]')).toBeVisible({
      timeout: 60_000,
    });
  });
});
