import type { Page, Route } from "@playwright/test";

import { createBot, policyNow, restorePolicy, rpc } from "../../src/account.ts";
import { settleChat } from "../../src/chat.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The development Hermes keeps the approval mode of the last run that saved a policy, and with
// "off" no step waits for a person.
let policy: Record<string, unknown>;
test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  ({ policy } = await policyNow(stack, cookies));
  await restorePolicy(stack, cookies, { ...policy, approvalMode: "manual" });
});
test.afterAll(async ({ stack, owner }) => {
  await restorePolicy(stack, (await owner.session()).cookies, policy);
});

// What a Bot waits on the person for, with bora of the development Hermes: an approval for a
// recursive delete inside the workspace (Hermes's approval rules stop it), and clarify questions.
// The fake model plays them for "[[scenario: approval]]", "[[scenario: question]]" and
// "[[scenario: questions]]" (scripts/dev/fake-model.mjs). A request for a secret
// ("[[scenario: secret ...]]") or for a code to scan ("[[scenario: scan ...]]") is asked by a Bot
// the spec makes, which carries Novogent's plugin.

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const card = (page: Page) => log(page).locator("section[data-ask]").last();

async function openChat(page: Page, bot = fixtures.bora): Promise<void> {
  await page.goto(`/bots/${bot}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

async function say(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

test("an approval card shows the command and its reason; Allow lets the step run and leaves a receipt", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Clean up the old build [[scenario: approval]]");
  await expect(card(page)).toBeVisible({ timeout: 60_000 });
  await expect(card(page).locator("pre")).toHaveText("rm -rf ./novogent-scratch/old-build");

  await capture("chat-approval", async (each) => {
    await openChat(each);
    await expect(card(each).locator("pre")).toBeVisible({ timeout: 60_000 });
  });

  // Allow is the primary button, last in reading order.
  await card(page).locator('[data-choice="once"]').click();
  await expect(
    log(page).locator("article").filter({ hasText: "Done with the clean-up." }).last(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(log(page).locator("section[data-ask]")).toHaveCount(0);
});

test("a denied approval stops the step, and the receipt says so", async ({ page }) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Clean up again [[scenario: approval]]");
  await expect(card(page)).toBeVisible({ timeout: 60_000 });
  await card(page).locator('[data-choice="deny"]').click();
  await expect(log(page).locator("section[data-ask]")).toHaveCount(0, { timeout: 30_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
});

test("a question offers its choices with the Bot's suggestion; one choice answers it, and the card closes with Undo", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Pick a cover [[scenario: question]]");
  await expect(card(page).getByRole("radiogroup")).toBeVisible({ timeout: 60_000 });
  await expect(
    card(page).locator('button[type="submit"]'),
    "a lone question with one answer to pick needs no Send",
  ).toHaveCount(0);

  await capture("chat-question", async (each) => {
    await openChat(each);
    await expect(card(each).getByRole("radiogroup")).toBeVisible({ timeout: 60_000 });
  });

  // Choices are reachable by keyboard, and the choice is the answer.
  const second = card(page).getByRole("radio").nth(1);
  await second.focus();
  await page.keyboard.press("Enter");
  await expect(
    log(page).locator("article").filter({ hasText: "You picked: Slate." }).last(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    log(page).locator('[data-answered] button[data-action="take-back"]').last(),
  ).toBeVisible();
});

test("several questions arrive one after another, multiple choice and free text included", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Set up the meeting [[scenario: questions]]");
  await expect(card(page).getByRole("radiogroup")).toBeVisible({ timeout: 60_000 });
  await card(page).getByRole("radio").first().click();

  await expect(card(page).getByRole("checkbox").first()).toBeVisible({ timeout: 60_000 });
  await card(page).getByRole("checkbox").nth(0).click();
  await card(page).getByRole("checkbox").nth(2).click();
  await capture("chat-question-multiple", async (each) => {
    await openChat(each);
    await expect(card(each).getByRole("checkbox").first()).toBeVisible({ timeout: 60_000 });
  });
  await card(page).locator('button[type="submit"]').click();

  const text = card(page).locator("textarea");
  await expect(text).toBeVisible({ timeout: 60_000 });
  await text.fill("Keep it short");
  await card(page).locator('button[type="submit"]').click();
  await expect(
    log(page).locator("article").filter({ hasText: "Thanks, I have your answers" }).last(),
  ).toContainText("Budget, Roadmap", { timeout: 60_000 });
});

test("a message written while a question waits takes its place, without a Stopped note", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Pick a cover again [[scenario: question]]");
  await expect(card(page).getByRole("radiogroup")).toBeVisible({ timeout: 60_000 });
  const instead = `Never mind the cover ${Date.now()}`;
  await say(page, instead);
  await expect(log(page).locator("section[data-ask]")).toHaveCount(0, { timeout: 30_000 });
  await expect(
    log(page)
      .locator("article")
      .filter({ hasText: `Fake reply: ${instead}` })
      .last(),
  ).toBeVisible({
    timeout: 60_000,
  });
});

test("ask first can be switched off for this chat from the chat's menu, and back from the composer; beside the side panel its chip folds into the plus", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const ask = () => rpc(stack, "bots/setAskFirst", { botId: fixtures.bora, on: true }, cookies);
  await ask();
  try {
    await settleChat(page, fixtures.bora);
    // While the Bot asks first the composer shows no chip; going ahead without asking shows one.
    const chip = page.locator('[data-chip="ask-first"]');
    await page.locator('[data-composer="add"]').click();
    await expect(page.locator('[data-ask="on"]')).toHaveAttribute("aria-checked", "true", {
      timeout: 30_000,
    });
    await page.keyboard.press("Escape");
    await expect(chip).toHaveCount(0);
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="ask-first"]').click();
    await expect(chip).toHaveAttribute("data-asks", "off", { timeout: 30_000 });
    // A phone's pill has no room for the chip: its "+" holds the choice.
    await capture("chat-not-asking-first", async (each) => {
      await openChat(each);
      await each.locator('[data-composer="add"]').click();
      await expect(each.locator('[data-ask="off"]')).toHaveAttribute("aria-checked", "true", {
        timeout: 60_000,
      });
    });
    // Beside the side panel the box has no room for the chip: "+" carries its dot instead, Send keeps
    // only its arrow and the row stays inside the box.
    await page.setViewportSize({ width: 1200, height: 800 });
    const panel = page.locator('[data-tool="panel"]');
    const dot = page.locator('[data-composer="add"] > span');
    await panel.click({ timeout: 15_000 });
    await expect(dot).toBeVisible();
    await expect(chip).toBeHidden();
    await expect(
      page.locator("#chat-send-menu").locator("..").locator('button[type="submit"] svg'),
    ).toBeVisible();
    const row = page.locator('[data-composer="add"]').locator("..");
    expect(await row.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await panel.click({ timeout: 15_000 });
    await expect(dot).toBeHidden();
    await chip.click({ timeout: 15_000 });
    await page.locator('[data-ask="on"]').click({ timeout: 15_000 });
    await expect(chip).toHaveCount(0, { timeout: 30_000 });
    expect(await rpc(stack, "bots/askFirst", { botId: fixtures.bora }, cookies)).toBe("on");
  } finally {
    await ask();
  }
});

test("a Bot's request for a secret is a masked card; what is typed is saved from the person's device and never shows in the chat", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  test.setTimeout(300_000);
  const stamp = Date.now();
  const profileName = `keeper-${stamp.toString(36)}`;
  const { cookies } = await owner.session();
  const bot = await createBot(
    stack,
    { profileName, name: `Keeper ${stamp}`, hue: 220, role: "", soul: "" },
    cookies,
  );
  try {
    const name = `SMOKE_KEY_${stamp}`;
    const value = `smoke-value-${stamp}`;
    const label = "Notes key";
    await openChat(page, bot);
    await say(
      page,
      `Read my notes [[scenario: secret passwords.addKey|{"botId":"${bot}","name":"${name}"}|value|${label}]]`,
    );
    const waiting = (on: Page) => on.getByRole("log").locator('[data-secret="waiting"]');
    const request = waiting(page);
    await expect(request).toBeVisible({ timeout: 60_000 });
    // The plugin's tool reached the server, which checked the request and answered the Bot at once.
    await expect(
      log(page).locator("article").filter({ hasText: "The request says:" }),
    ).toContainText("Asked. A card in this chat takes the value", { timeout: 60_000 });
    // What the value is for comes from the server, whatever the Bot wrote as its reason.
    await expect(request.locator('[data-secret-for="passwords.addKey"]')).toBeVisible();
    const save = request.locator('button[type="submit"]');
    await expect(save, "nothing is typed yet").toBeDisabled();

    await capture("chat-secret-request", async (each) => {
      await openChat(each, bot);
      await expect(waiting(each)).toBeVisible({ timeout: 60_000 });
    });

    const field = request.locator('input[type="password"]');
    await field.fill(value);
    await field.press("Enter");
    await expect(log(page).locator('[data-secret="saved"]')).toBeVisible({ timeout: 60_000 });
    // The Bot repeats everything it was told about the answer: how it went, without the value.
    const told = log(page)
      .locator("article")
      .filter({ hasText: "About the secret (done) I was told:" });
    await expect(told).toBeVisible({ timeout: 60_000 });
    await expect(told).toContainText("passwords.addKey ran with it");
    // The turn that told the Bot is an event in the chat: who gave what, never the turn's words.
    const given = log(page).locator('[data-wake="secret"][data-outcome="done"]');
    await expect(given).toContainText(label, { timeout: 60_000 });
    await expect(log(page)).not.toContainText("[Novogent secret");
    await expect(log(page)).not.toContainText(value);

    // The answer is kept in the chat itself: the card reads as answered when the chat is opened again.
    await openChat(page, bot);
    await expect(given).toContainText(label, { timeout: 60_000 });
    await expect(log(page).locator('[data-secret="answered"]')).toBeVisible({ timeout: 60_000 });
    await expect(waiting(page)).toHaveCount(0);
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});

/** An oRPC answer as the RPC link reads it. */
const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });

/**
 * A WhatsApp link answered in the browser: no account is ever contacted. Hermes starts a real
 * pairing bridge for a code, so the card's start is answered here, its code is a stand-in, and every
 * procedure that would start or stop a real link is refused before it leaves the browser.
 */
async function standInLink(on: Page, link: { started: boolean }): Promise<void> {
  await on.route(
    /\/rpc\/messaging\/(whatsAppStart|whatsAppCancel|telegramStart|telegramCancel)/,
    (route) =>
      route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({
          json: { defined: false, code: "FORBIDDEN", status: 403, message: "FORBIDDEN" },
        }),
      }),
  );
  await on.route(/\/rpc\/scans\/start/, (route) => {
    link.started = true;
    return answer(route, { outcome: "started" });
  });
  await on.route(/\/rpc\/messaging\/setups/, (route) =>
    answer(route, {
      telegram: null,
      whatsapp: link.started
        ? {
            phase: "waiting",
            mode: "spare",
            qr: "2@smoke-stand-in-code",
            expiresAt: Date.now() + 9 * 60_000,
            account: null,
            failure: null,
            restart: null,
          }
        : null,
    }),
  );
}

test("a Bot's request for a scan is a card; the code shows on the person's own screen, and again after a reload", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  test.setTimeout(300_000);
  const stamp = Date.now();
  const profileName = `linker-${stamp.toString(36)}`;
  const { cookies } = await owner.session();
  const bot = await createBot(
    stack,
    { profileName, name: `Linker ${stamp}`, hue: 140, role: "", soul: "" },
    cookies,
  );
  try {
    const link = { started: false };
    await standInLink(page, link);
    await openChat(page, bot);
    await say(
      page,
      `Put yourself on WhatsApp [[scenario: scan messaging.whatsAppStart|{"botId":"${bot}","mode":"spare"}]]`,
    );
    const scan = (on: Page, state: string) =>
      on
        .getByRole("log")
        .locator(`[data-scan="${state}"][data-scan-for="messaging.whatsAppStart"]`);
    await expect(scan(page, "ready")).toBeVisible({ timeout: 60_000 });
    // The plugin's tool reached the server, which checked the request and answered the Bot at once.
    await expect(
      log(page).locator("article").filter({ hasText: "The request says:" }),
    ).toContainText("Asked. A card in this chat shows", { timeout: 60_000 });

    await scan(page, "ready").locator("[data-scan-start]").click();
    await expect(scan(page, "waiting").locator("svg[data-qr]")).toBeVisible({ timeout: 30_000 });

    await capture("chat-scan-request", async (each) => {
      await standInLink(each, { started: true });
      await openChat(each, bot);
      await expect(scan(each, "waiting").locator("svg[data-qr]")).toBeVisible({ timeout: 60_000 });
    });

    // The card is drawn from the chat's own row and the link as the server reads it: a reload
    // shows the same code waiting.
    await page.reload();
    await expect(composer(page)).toBeVisible({ timeout: 60_000 });
    await expect(scan(page, "waiting").locator("svg[data-qr]")).toBeVisible({ timeout: 60_000 });
    await expect(log(page)).not.toContainText("smoke-stand-in-code");
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});

test("settings a Bot offers are one card the owner changes and applies, and the Bot hears the choice", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  test.setTimeout(300_000);
  const stamp = Date.now();
  const { cookies } = await owner.session();
  const bot = await createBot(
    stack,
    {
      profileName: `advisor-${stamp.toString(36)}`,
      name: `Advisor ${stamp}`,
      hue: 60,
      role: "",
      soul: "",
    },
    cookies,
  );
  try {
    await openChat(page, bot);
    await say(
      page,
      'Suit yourself to me [[scenario: settings [{"setting":"answerLength","value":"short"},{"setting":"answerTone","value":"direct"}]]]',
    );
    const offer = (on: Page, state: string) =>
      on.getByRole("log").locator(`[data-offer="${state}"]`);
    const length = offer(page, "waiting").locator('[data-setting="answerLength"]');
    await expect(length).toHaveAttribute("data-value", "short", { timeout: 60_000 });
    await capture("chat-settings-offer", async (each) => {
      await openChat(each, bot);
      await expect(offer(each, "waiting")).toBeVisible({ timeout: 60_000 });
    });
    await length.locator('input[value="detailed"]').check({ force: true });
    await expect(length).toHaveAttribute("data-value", "detailed");
    await offer(page, "waiting").locator('button[name="apply"]').click();
    await expect(offer(page, "applied")).toBeVisible({ timeout: 60_000 });
    await expect(log(page).locator('[data-wake="settings"][data-outcome="applied"]')).toBeVisible({
      timeout: 60_000,
    });
    await expect(log(page)).toContainText("answerLength: detailed; answerTone: direct", {
      timeout: 60_000,
    });
    const saved = await rpc(stack, "botAdmin/get", { botId: bot }, cookies);
    expect(saved).toMatchObject({ answerStyle: { length: "detailed", tone: "direct" } });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});
