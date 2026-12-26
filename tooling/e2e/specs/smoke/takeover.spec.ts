import { randomBytes } from "node:crypto";

import type { Page, Route } from "@playwright/test";

import { rpc, type StateCookie } from "../../src/account.ts";
import { chooseChromium } from "../../src/browser.ts";
import { unreached } from "../../src/capture.ts";
import { testComputer } from "../../src/computer.ts";
import {
  browserKeys,
  fakePushManager,
  forgetDevices,
  pushService,
  turnOnNotes,
} from "../../src/push.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// A Bot's request for a person to take its computer over for a login step (the Computer module),
// with a Bot this spec makes on the development Hermes: the fake model's takeover scenario calls
// Novogent's plugin tool ask_to_take_over. The request reaches the person as a push and as a card in
// the chat and the Hub; the person turns the computer on and takes it over from the card, sees the
// step on the screen, hands it back, and the Bot's next turn carries on. A second request is
// declined with Not now. States the run cannot hold still (someone else has it, none on this
// Hermes) are captured with a mocked computer status.

const chromium = chooseChromium();
test.use({
  // The push sign-up registers the app's real service worker; captures block it.
  serviceWorkers: "allow",
  launchOptions: {
    ...(chromium.executablePath ? { executablePath: chromium.executablePath } : {}),
    args: ["--disable-features=NativeNotifications,SystemNotifications"],
    env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: "unix:path=/nonexistent" },
  },
});
test.describe.configure({ mode: "serial", timeout: 900_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `pilot-${tag}`;
let testBotId: string;
const NAME = `Pilot ${tag}`;
const OWNER = "Smoke check";
const SIGN_IN = "Sign in to the notes site";
const CODE = "Enter the code sent to your phone";
const DETAIL = "The sign-in page is open in my browser. Leave the page open when you are done.";
const STATUS = /\/rpc\/computer\/status/;
let screen: Awaited<ReturnType<typeof testComputer>> | undefined;

const log = (page: Page) => page.getByRole("log");
const card = (page: Page, state?: string) =>
  log(page)
    .locator(`section[data-event="takeover"]${state ? `[data-state="${state}"]` : ""}`)
    .last();
const action = (page: Page, name: string) => card(page).locator(`[data-takeover-action="${name}"]`);
const viewer = (page: Page) => page.locator("dialog[data-live-viewer]");
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await expect(log(page)).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
}

/** The computer as the API says it, for the spec's own checks. */
async function computerNow(stack: StackUrls, cookies: readonly StateCookie[]) {
  const status = await rpc(stack, "computer/status", { botId: testBotId }, cookies);
  if (!isRecord(status)) throw new Error("no computer status");
  return status;
}

/** The waiting request's id, once the Bot's tool call has recorded it. */
async function waitingAsk(stack: StackUrls, cookies: readonly StateCookie[], step: string) {
  let id = "";
  await expect
    .poll(
      async () => {
        const ask = (await computerNow(stack, cookies)).ask;
        id = isRecord(ask) && ask.step === step ? String(ask.id) : "";
        return id;
      },
      { timeout: 120_000, message: `the request "${step}" is recorded` },
    )
    .not.toBe("");
  return id;
}

/** Answers the computer's status with `extra` over a running computer the Bot has. */
const mockedStatus = (extra: Record<string, unknown>) => (route: Route) =>
  route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({
      json: {
        availability: "available",
        supported: true,
        installed: true,
        running: true,
        control: "bot",
        since: Date.now() - 60_000,
        reason: "",
        ask: null,
        blocker: null,
        size: { width: 1440, height: 900 },
        missing: [],
        placement: "gateway",
        memoryAvailableMb: 6144,
        canSetUp: true,
        setup: null,
        ...extra,
      },
    }),
  });

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  screen = await testComputer(stack, cookies, profileName, NAME);
  testBotId = screen.botId;
});

test.afterAll(async () => {
  await screen?.remove();
});

test("a Bot's login step reaches the person, who takes the computer over, does it and hands it back, and the Bot carries on", async ({
  page,
  capture,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  const service = await pushService();
  const keys = browserKeys();
  try {
    await page.context().grantPermissions(["notifications"]);
    await fakePushManager(page, service.endpoint, keys.keys);
    await turnOnNotes(page);

    // The person is elsewhere in the app when the Bot asks; its computer is off.
    expect((await computerNow(stack, cookies)).running).toBe(false);
    const before = service.received.length;
    await rpc(
      stack,
      "bots/send",
      { botId: testBotId, text: `Please sign in for me [[scenario: takeover ${SIGN_IN}]]` },
      cookies,
    );
    const id = await waitingAsk(stack, cookies, SIGN_IN);
    let note: Record<string, unknown> = {};
    await expect
      .poll(
        () => {
          for (const push of service.received.slice(before)) {
            const opened = keys.open(push.body);
            if (isRecord(opened) && opened.tag === `novogent-decision-${id}`) {
              note = opened;
              return true;
            }
          }
          return false;
        },
        { timeout: 120_000, message: "the request's push arrives" },
      )
      .toBe(true);
    expect(note).toMatchObject({
      title: NAME,
      href: `/company/decisions/${id}`,
      ask: true,
    });
    expect(String(note.body)).toMatch(/Sign in to the notes site/);
    expect(
      note.actions,
      "a request has no answer buttons: taking over needs the app",
    ).toBeUndefined();

    // A phone's Hub waits on it with the Bot's words; from 900 px For you does.
    const wide = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/company");
    const hubCard = page.locator(
      `#hub-waiting section[data-event="takeover"][data-decision="${id}"]`,
    );
    await expect(hubCard).toBeVisible({ timeout: 60_000 });
    await expect(hubCard).toContainText(SIGN_IN);
    if (wide) await page.setViewportSize(wide);
    await page.goto(`/waiting?open=decision:${id}`);
    await expect(page.locator("#for-you")).toContainText(SIGN_IN, { timeout: 60_000 });

    // Hermes runs a Bot's computer on Linux hosts only; elsewhere the card says nobody can take it
    // over, and every step that needs the computer stays unreached.
    if ((await computerNow(stack, cookies)).supported !== true) {
      await openChat(page);
      await expect(card(page, "unavailable")).toContainText(SIGN_IN, { timeout: 60_000 });
      unreached(
        info,
        "takeover-card-off",
        "Hermes runs a Bot's computer on Linux hosts only, and this run's development Hermes is on another",
      );
      return;
    }

    // In the chat, where the Bot asked: the card offers to turn the computer on first.
    await openChat(page);
    await expect(card(page, "off")).toBeVisible({ timeout: 60_000 });
    await expect(card(page)).toContainText(SIGN_IN);
    await expect(card(page)).toContainText(DETAIL);
    await capture("takeover-card-off", async (each) => {
      await openChat(each);
      await expect(card(each, "off")).toBeVisible({ timeout: 60_000 });
    });
    await capture("takeover-for-you", async (each) => {
      await each.goto(`/waiting?open=decision:${id}`);
      await expect(each.locator("main")).toContainText(SIGN_IN, { timeout: 60_000 });
    });

    // From the keyboard: turn on and take over opens the computer in this page's control, with
    // the step over the screen and as Hermes's reason for the hold.
    await action(page, "turn-on").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/bots/${testBotId}/computer`), { timeout: 180_000 });
    await expect(viewer(page)).toHaveAttribute("data-control", "you", { timeout: 120_000 });
    await expect(viewer(page).locator("[data-computer-ask]")).toContainText(SIGN_IN);
    await expect(viewer(page)).toHaveAttribute("data-live-state", "live", { timeout: 60_000 });
    const held = await computerNow(stack, cookies);
    expect(held.reason, "Hermes holds the screen for the step").toBe(SIGN_IN);
    expect(isRecord(held.ask) && held.ask.takenBy).toBe(OWNER);
    const ask = { id, step: SIGN_IN, detail: DETAIL, at: Date.now() - 60_000, takenBy: OWNER };
    await capture("takeover-viewer-yours", async (each) => {
      await each.route(STATUS, mockedStatus({ control: "you", reason: SIGN_IN, ask }));
      await each.goto(`/bots/${testBotId}/computer?watch=true`);
      await expect(viewer(each).locator("[data-computer-ask]")).toBeVisible({ timeout: 60_000 });
    });
    await capture("takeover-computer-ask", async (each) => {
      await each.route(STATUS, mockedStatus({ control: "you-elsewhere", reason: SIGN_IN, ask }));
      await each.goto(`/bots/${testBotId}/computer`);
      await expect(each.locator("#computer-ask")).toContainText(SIGN_IN, { timeout: 60_000 });
    });
    await capture("takeover-card-yours", async (each) => {
      await openChat(each);
      await expect(card(each, "yours")).toBeVisible({ timeout: 60_000 });
    });

    // Handing it back tells the Bot, whose next turn carries on from the step.
    await viewer(page).locator('[data-computer-action="give-back"]').click();
    await expect(viewer(page)).toHaveCount(0, { timeout: 30_000 });
    await expect(page.locator("[data-sonner-toast]").last()).toContainText(NAME);
    await expect(page.locator("#computer-ask")).toHaveCount(0, { timeout: 30_000 });
    await expect
      .poll(
        async () => JSON.stringify(await rpc(stack, "bots/history", { botId: testBotId }, cookies)),
        {
          timeout: 120_000,
          message: "the Bot carries on after the hand-back",
        },
      )
      .toContain(`Back on my computer after \\"${SIGN_IN}\\". Carrying on from there.`);
    // Only a browser on the server itself keeps its sign-ins; one in a sandbox has no list.
    const signIns = await rpc(stack, "computer/signIns", { botId: testBotId }, cookies);
    if (held.placement === "gateway")
      expect(signIns, "the site the person signed in to is on the Bot's list").toMatchObject({
        kept: true,
        sites: [{ site: "notes.example.com", how: "person", waiting: false }],
      });
    else {
      expect(signIns).toEqual({ kept: false, sites: [] });
      unreached(
        info,
        "takeover-sign-in-listed",
        "this host runs the test Bot's computer in a sandbox, whose browser keeps no sign-ins; test_sign_ins.py holds the list",
      );
    }
    const settled = await rpc(stack, "company/decision", { id }, cookies);
    expect(settled).toMatchObject({
      kind: "takeover",
      status: "settled",
      choice: "done",
      delivered: true,
    });
    await openChat(page);
    await expect(card(page, "handed-back")).toContainText(OWNER, { timeout: 60_000 });
    await expect(
      log(page).locator(`a[data-wake="decision"][href$="/company/decisions/${id}"]`),
    ).toBeVisible();
    await expect(log(page).getByText("Carrying on from there.").last()).toBeVisible();
    await capture("takeover-card-handed-back", async (each) => {
      await openChat(each);
      await expect(card(each, "handed-back")).toBeVisible({ timeout: 60_000 });
    });
    await capture("takeover-decision", async (each) => {
      await each.goto(`/company/decisions/${id}`);
      await expect(each.locator("#decision-outcome")).toBeVisible({ timeout: 60_000 });
      await expect(each.locator("#decision-delivery")).toBeVisible();
    });

    // A done request takes no answer; only handing the computer back made it done.
    await expect(
      rpc(stack, "company/answer", { id, choice: "declined" }, cookies),
    ).rejects.toMatchObject({
      status: 409,
    });

    // A second request while the computer is on: Take over is offered; Not now tells the Bot.
    await rpc(
      stack,
      "bots/send",
      { botId: testBotId, text: `And the code please [[scenario: takeover ${CODE}]]` },
      cookies,
    );
    const second = await waitingAsk(stack, cookies, CODE);
    await openChat(page);
    await expect(card(page, "waiting")).toContainText(CODE, { timeout: 60_000 });
    await expect(
      rpc(stack, "company/answer", { id: second, choice: "done" }, cookies),
      "done is not an answer the card can give",
    ).rejects.toMatchObject({ status: 422 });
    await capture("takeover-card-waiting", async (each) => {
      await openChat(each);
      await expect(card(each, "waiting")).toBeVisible({ timeout: 60_000 });
    });
    const secondAsk = { id: second, step: CODE, detail: DETAIL, at: Date.now(), takenBy: "Deniz" };
    await capture("takeover-card-someone", async (each) => {
      await each.route(STATUS, mockedStatus({ control: "someone", ask: secondAsk }));
      await openChat(each);
      await expect(card(each, "someone")).toContainText("Deniz", { timeout: 60_000 });
    });
    await capture("takeover-card-unavailable", async (each) => {
      await each.route(STATUS, (route) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ json: { availability: "unavailable" } }),
        }),
      );
      await openChat(each);
      await expect(card(each, "unavailable")).toBeVisible({ timeout: 60_000 });
    });
    await action(page, "decline").click();
    await expect(card(page, "declined")).toContainText(OWNER, { timeout: 30_000 });
    await expect
      .poll(
        async () => JSON.stringify(await rpc(stack, "bots/history", { botId: testBotId }, cookies)),
        {
          timeout: 120_000,
          message: "the Bot carries on without the step",
        },
      )
      .toContain(`Understood, I will carry on without \\"${CODE}\\".`);
    expect((await computerNow(stack, cookies)).ask).toBeNull();
    await capture("takeover-card-declined", async (each) => {
      await openChat(each);
      await expect(card(each, "declined")).toBeVisible({ timeout: 60_000 });
    });

    await rpc(stack, "computer/stop", { botId: testBotId, force: true }, cookies, 120_000);
    unreached(
      info,
      "takeover-card-blocked",
      "a server short of memory refuses to start the computer; this machine has enough, and the off card's turn on button is disabled from the same status field",
    );
  } finally {
    await forgetDevices(stack, cookies);
    await service.close();
  }
});
