import type { Page, Route } from "@playwright/test";

import { createInvitationToken, newCredentials, Refused, rpc, signUp } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { busy } from "../../src/controls.ts";
import { scriptLiveStream } from "../../src/live-socket.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's Messaging page (/bots/$botId/messaging, ?channel=telegram|whatsapp, ?platform=<id>) and
// its tile, with
// ada of the development Hermes. No real Telegram or WhatsApp account is ever contacted: a
// Telegram code comes from Hermes's setup service on the internet and a WhatsApp code from a
// bridge Hermes downloads, so every step past the intro is answered at the network level, and
// every procedure that would start a setup, change a channel or restart messaging is refused
// before it leaves the browser. Elements are found by role, id and data attribute, never by text.

const OVERVIEW = /\/rpc\/messaging\/overview/;
const SETUPS = /\/rpc\/messaging\/setups/;
const PEOPLE = /\/rpc\/messaging\/people/;
const CHECK = /\/rpc\/messaging\/check/;
const TELEGRAM_START = /\/rpc\/messaging\/telegramStart/;
const SAVE_PLATFORM = /\/rpc\/messaging\/savePlatform/;
const WHATSAPP_START = /\/rpc\/messaging\/whatsAppStart/;
const OUTSIDE_EFFECTS =
  /\/rpc\/messaging\/(telegramStart|telegramCancel|telegramLink|whatsAppStart|whatsAppCancel|turnOff|savePlatform|startGateway|restartGateway|allow|dismiss|revoke)/;

// In an evidence run each capture takes twelve screenshots; a test holds a few of them.
test.describe.configure({ timeout: 900_000 });

/** An oRPC answer as the RPC link reads it. */
const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });

const off = {
  state: "off",
  problem: null,
  shared: false,
  username: null,
  mode: null,
  account: null,
};
const overview = (
  change: Record<string, unknown> = {},
  channels: Record<string, unknown> = {},
) => ({
  canManage: true,
  gateway: "running",
  restartNeeded: false,
  channels: { telegram: off, whatsapp: off, ...channels },
  platforms: [],
  rules: {},
  owners: {},
  accounts: {},
  provesSender: ["telegram", "whatsapp", "slack"],
  ...change,
});
const field = (key: string, change: Record<string, unknown> = {}) => ({
  key,
  label: key,
  description: "",
  help: "",
  url: null,
  required: false,
  set: false,
  secret: false,
  list: false,
  advanced: false,
  value: null,
  ...change,
});
/** Slack as Hermes declares it: two tokens, the people let in, and one advanced setting. */
const slack = (change: Record<string, unknown> = {}) => ({
  id: "slack",
  name: "Slack",
  description: "Use Hermes from Slack via Socket Mode.",
  guide: "https://api.slack.com/apps",
  state: "off",
  problem: null,
  configured: false,
  shared: false,
  hermesSays: null,
  homeChannel: null,
  fields: [
    field("SLACK_BOT_TOKEN", { label: "Slack Bot Token", required: true, secret: true }),
    field("SLACK_APP_TOKEN", { label: "Slack App Token", required: true, secret: true }),
    field("SLACK_ALLOWED_USERS", { label: "Allowed Slack member IDs", list: true, value: "" }),
    field("SLACK_HOME_CHANNEL", { label: "Home channel ID", advanced: true }),
  ],
  ...change,
});
const discord = {
  ...slack(),
  id: "discord",
  name: "Discord",
  description: "",
  guide: null,
  state: "on",
  configured: true,
  homeChannel: "#general",
  fields: [field("DISCORD_BOT_TOKEN", { required: true, set: true, secret: true })],
};
const telegramSetup = (phase: string, change: Record<string, unknown> = {}) => ({
  phase,
  link: "https://t.me/example_setup_bot?start=smoke",
  qr: "https://t.me/example_setup_bot?start=smoke",
  expiresAt: Date.now() + 9 * 60_000 + 41_000,
  username: null,
  failure: null,
  restart: null,
  ...change,
});
const whatsAppLink = (phase: string, change: Record<string, unknown> = {}) => ({
  phase,
  mode: "spare",
  qr: null,
  expiresAt: Date.now() + 9 * 60_000,
  account: null,
  failure: null,
  restart: null,
  ...change,
});
const request = (requestId: string, platform: string, userName: string, minutesAgo: number) => ({
  botId: fixtures.ada,
  platform,
  requestId,
  userName,
  userId: platform === "telegram" ? "424242" : "155@lid",
  at: (Math.floor(Date.now() / 60_000) - minutesAgo) * 60_000,
});

/** Refuses every procedure with an effect outside this page, so nothing reaches Hermes or the internet. */
async function guard(page: Page): Promise<void> {
  await page.route(OUTSIDE_EFFECTS, (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({
        json: { defined: false, code: "FORBIDDEN", status: 403, message: "FORBIDDEN" },
      }),
    }),
  );
}

async function mock(
  page: Page,
  answers: {
    overview?: unknown;
    setups?: unknown;
    people?: unknown;
    requests?: { requests: ReturnType<typeof request>[]; offline: string[] } | null;
  },
): Promise<void> {
  await guard(page);
  if (answers.overview) await page.route(OVERVIEW, (route) => answer(route, answers.overview));
  if (answers.setups) await page.route(SETUPS, (route) => answer(route, answers.setups));
  if (answers.people) await page.route(PEOPLE, (route) => answer(route, answers.people));
  const { requests } = answers;
  if (requests !== undefined)
    await scriptLiveStream(page, "live.watch", () => [{ type: "requests", requests }]);
}

async function open(page: Page, query = ""): Promise<void> {
  await page.goto(`/bots/${fixtures.ada}/messaging${query}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
}

test("ada's Messaging page lists Telegram and WhatsApp, and its tile says Off", async ({
  page,
  capture,
}) => {
  await guard(page);
  await page.goto(`/bots/${fixtures.ada}/about`);
  const tile = page.locator(`main a[href="/bots/${fixtures.ada}/messaging"]`);
  await expect(tile).toBeVisible({ timeout: 60_000 });
  await expect(tile.locator(".animate-fade"), "the tile names its state").toBeVisible({
    timeout: 60_000,
  });
  await capture("messaging-tile", async (each) => {
    await each.goto(`/bots/${fixtures.ada}/about`);
    await expect(
      each.locator(`main a[href="/bots/${fixtures.ada}/messaging"] .animate-fade`),
    ).toBeVisible({
      timeout: 60_000,
    });
  });

  await tile.click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/messaging$`));
  await expect(page.locator("main [data-channel]")).toHaveCount(2, { timeout: 60_000 });
  // The development Hermes's own platform list, read for ada's profile, lists the other apps.
  await expect(page.locator("main [data-platform]").first()).toBeVisible();
  await capture("messaging", async (each) => {
    await guard(each);
    await open(each);
    await expect(each.locator("main [data-channel]")).toHaveCount(2);
  });

  // Keyboard only: Tab reaches the Telegram row, Enter opens it.
  const telegram = page.locator('main [data-channel="telegram"]');
  for (
    let i = 0;
    i < 40 && !(await telegram.evaluate((el) => el === document.activeElement));
    i++
  ) {
    await page.keyboard.press("Tab");
  }
  await expect(telegram).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/channel=telegram/);
  await expect(page.locator("main [data-telegram-start]")).toBeVisible();
});

test("Telegram's intro offers a code, or a bot the person already has, with its token masked", async ({
  page,
  capture,
}) => {
  await guard(page);
  await open(page, "?channel=telegram");
  await expect(page.locator("main [data-telegram-start]")).toBeVisible();
  await capture("messaging-telegram-intro", async (each) => {
    await guard(each);
    await open(each, "?channel=telegram");
    await expect(each.locator("main [data-telegram-start]")).toBeVisible();
  });

  // Keyboard: open the token form, type something that is not a token, Enter refuses it in place.
  await page.locator("main [data-token-open]").focus();
  await page.keyboard.press("Enter");
  const field = page.locator('main input[type="password"]');
  await expect(field, "opening the form moves focus to the token").toBeFocused();
  await page.keyboard.type("not-a-bot-token");
  await field.press("Enter");
  await expect(page.locator('main [role="alert"]')).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await capture("messaging-telegram-token", async (each) => {
    await guard(each);
    await open(each, "?channel=telegram");
    await each.locator("main [data-token-open]").click();
    await each.locator('main input[type="password"]').fill("not-a-bot-token");
    await each.locator('main input[type="password"]').press("Enter");
    await expect(each.locator('main [role="alert"]')).toBeVisible();
  });

  // The setup service refusing: the reason stays under the button.
  await capture("messaging-telegram-start-failed", async (each) => {
    await guard(each);
    await each.route(TELEGRAM_START, (route) => answer(route, { ok: false, reason: "service" }));
    await open(each, "?channel=telegram");
    await each.locator("main [data-telegram-start]").click();
    await expect(each.locator('main [role="alert"]')).toBeVisible();
  });
});

test("a Telegram code shows with its steps and countdown, then expires, finishes or fails", async ({
  page,
  capture,
}) => {
  await mock(page, { setups: { telegram: telegramSetup("waiting"), whatsapp: null } });
  await open(page, "?channel=telegram");
  await expect(page.locator('main svg[role="img"]')).toBeVisible();
  await expect(page.locator("main ol li")).toHaveCount(3);
  await expect(page.locator('main a[href^="https://t.me/"]')).toHaveAttribute("target", "_blank");
  await capture("messaging-telegram-code", async (each) => {
    await mock(each, { setups: { telegram: telegramSetup("waiting"), whatsapp: null } });
    await open(each, "?channel=telegram");
    await expect(each.locator('main svg[role="img"]')).toBeVisible();
  });
  await capture("messaging-telegram-expired", async (each) => {
    await mock(each, {
      setups: {
        telegram: telegramSetup("expired", { expiresAt: Date.now() - 1000 }),
        whatsapp: null,
      },
    });
    await open(each, "?channel=telegram");
    await expect(each.locator("main [data-new-code]")).toBeVisible();
  });
  await capture("messaging-telegram-done", async (each) => {
    await mock(each, {
      setups: { telegram: telegramSetup("done", { username: "ada_novogent_bot" }), whatsapp: null },
    });
    await open(each, "?channel=telegram");
    await expect(each.locator("main [data-done]")).toBeVisible();
  });
  await capture("messaging-telegram-failed", async (each) => {
    await mock(each, {
      setups: { telegram: telegramSetup("failed", { failure: "claimed" }), whatsapp: null },
    });
    await open(each, "?channel=telegram");
    await expect(each.locator("main [data-again]")).toBeVisible();
  });
});

test("a set-up channel shows its status, Hermes's check, who is waiting and who may write", async ({
  page,
  capture,
}, info) => {
  const connected = {
    overview: overview(
      {},
      {
        whatsapp: {
          ...off,
          state: "on",
          mode: "spare",
          account: { name: "Ada's phone", phone: "15550100100" },
        },
        telegram: { ...off, state: "on", username: "ada_novogent_bot" },
      },
    ),
    setups: { telegram: null, whatsapp: null },
    people: {
      pending: [],
      allowed: [
        {
          platform: "whatsapp",
          userId: "155@lid",
          userName: "Maya Demir",
          at: Date.now() - 86_400_000,
        },
        { platform: "whatsapp", userId: "156@lid", userName: "", at: null },
      ],
    },
    requests: {
      requests: [
        request("aaaaaaaaaaaaaaaa", "whatsapp", "Sam Yılmaz", 4),
        request("bbbbbbbbbbbbbbbb", "telegram", "", 12),
      ],
      offline: [fixtures.bora],
    },
  };
  await mock(page, connected);
  await page.route(CHECK, (route) => answer(route, { verdict: "paired" }));
  await open(page, "?channel=whatsapp");
  await expect(page.locator("main [data-request]")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator("main #messaging-requests-unread")).toHaveCount(0);
  await expect(page.locator("main [data-remove]")).toHaveCount(2);
  await page.locator("main [data-check]").click();
  await expect(page.locator("main [data-check] + p")).not.toBeEmpty();
  await capture("messaging-whatsapp-connected", async (each) => {
    await mock(each, connected);
    await each.route(CHECK, (route) => answer(route, { verdict: "paired" }));
    await open(each, "?channel=whatsapp");
    await expect(each.locator("main [data-request]")).toHaveCount(1, { timeout: 30_000 });
    await each.locator("main [data-check]").click();
    await expect(each.locator("main [data-check] + p")).not.toBeEmpty();
  });

  // Turning off asks once, inline; Escape puts the question away and focus returns.
  await page.locator("main [data-turn-off]").click();
  await expect(page.locator("main [data-confirm]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("main [data-turn-off]")).toBeFocused();

  await capture("messaging-telegram-connected", async (each) => {
    await mock(each, connected);
    await open(each, "?channel=telegram");
    await expect(each.locator('main a[href="https://t.me/ada_novogent_bot"]')).toBeVisible();
    await each.locator("main [data-turn-off]").click();
    await expect(each.locator("main [data-confirm]")).toBeVisible();
  });

  // The main page: both on, and people waiting on either platform.
  await capture("messaging-requests", async (each) => {
    await mock(each, connected);
    await open(each);
    await expect(each.locator("main [data-request]")).toHaveCount(2, { timeout: 30_000 });
  });
  unreached(
    info,
    "messaging-request-allowed",
    "the receipt after Allow stays 6 s, shorter than one capture of a state in every width",
  );

  // Allow, then Undo while the receipt shows: the person is removed again.
  const revoked: unknown[] = [];
  await page.route(/\/rpc\/messaging\/allow/, (route) => answer(route, { ok: true }));
  await page.route(/\/rpc\/messaging\/revoke/, (route) => {
    revoked.push(route.request().postDataJSON());
    return answer(route, { ok: true });
  });
  await open(page);
  const waiting = page.locator("main [data-request]").first();
  await waiting.locator("[data-allow]").click();
  const undo = page.locator('main [data-request] button[data-action="take-back"]');
  await expect(undo).toBeVisible();
  await undo.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => revoked.length).toBe(1);
  expect(JSON.stringify(revoked[0])).toContain('"userId"');
  await expect(undo).toHaveCount(0);
});

test("WhatsApp asks which number, gets a code ready, shows it, and finishes or fails", async ({
  page,
  capture,
}) => {
  await guard(page);
  await open(page, "?channel=whatsapp");
  const self = page.locator('main [role="radio"][data-mode="self"]');
  await expect(self).toHaveAttribute("aria-checked", "true");
  // Keyboard: the arrow keys move between the two kinds of number.
  await self.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('main [role="radio"][data-mode="spare"]')).toBeFocused();
  await expect(page.locator('main [role="radio"][data-mode="spare"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await capture("messaging-whatsapp-intro", async (each) => {
    await guard(each);
    await open(each, "?channel=whatsapp");
    await expect(each.locator("main [data-whatsapp-start]")).toBeVisible();
  });
  await capture("messaging-whatsapp-getting-ready", async (each) => {
    await mock(each, { setups: { telegram: null, whatsapp: whatsAppLink("installing") } });
    await open(each, "?channel=whatsapp");
    await expect(each.locator("main [data-cancel]")).toBeVisible();
  });
  await capture("messaging-whatsapp-code", async (each) => {
    await mock(each, {
      setups: {
        telegram: null,
        whatsapp: whatsAppLink("waiting", {
          qr: "2@smoke-made-up-code-that-only-fills-a-qr,AAAA,BBBB,CCCC",
        }),
      },
    });
    await open(each, "?channel=whatsapp");
    await expect(each.locator('main svg[role="img"]')).toBeVisible();
  });
  await capture("messaging-whatsapp-done", async (each) => {
    await mock(each, {
      setups: {
        telegram: null,
        whatsapp: whatsAppLink("done", { account: { name: "Ada's phone", phone: "15550100100" } }),
      },
    });
    await open(each, "?channel=whatsapp");
    await expect(each.locator("main [data-done]")).toBeVisible();
  });
  await capture("messaging-whatsapp-failed", async (each) => {
    await mock(each, {
      setups: { telegram: null, whatsapp: whatsAppLink("failed", { failure: "install" }) },
    });
    await open(each, "?channel=whatsapp");
    await expect(each.locator("main [data-again]")).toBeVisible();
  });

  // Starting refused before it leaves the browser (the bridge would download): the link fails in words.
  await page.route(WHATSAPP_START, (route) => route.abort());
  await page.locator("main [data-whatsapp-start]").click();
  await expect(page.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
});

test("an email account that drops every mail says so until a check finds its mail server", async ({
  page,
  capture,
}) => {
  const email = (dropsAllMail: boolean) => ({
    ...discord,
    id: "email",
    name: "Email",
    homeChannel: null,
    dropsAllMail,
    fields: [field("EMAIL_AUTHSERV_ID", { label: "Mail server name" })],
  });
  let drops = true;
  await guard(page);
  await page.route(OVERVIEW, (route) => answer(route, overview({ platforms: [email(drops)] })));
  await page.route(CHECK, (route) => {
    drops = false;
    return answer(route, { verdict: "listed" });
  });
  await open(page, "?platform=email");
  await expect(page.locator("[data-drops-mail]")).toContainText("Mail server name");
  await page.locator("main [data-check]").press("Enter");
  await expect(page.locator("[data-drops-mail]")).toHaveCount(0);
  await capture("messaging-email-drops-mail", async (each) => {
    await mock(each, { overview: overview({ platforms: [email(true)] }) });
    await open(each, "?platform=email");
    await expect(each.locator("[data-drops-mail]")).toBeVisible();
  });
});

test("another app is set up from the settings Hermes declares, and a refused value shows Hermes's words at its field", async ({
  page,
  capture,
}) => {
  const listed = overview({ platforms: [slack(), discord] });
  await mock(page, { overview: listed, setups: { telegram: null, whatsapp: null } });
  await open(page);
  await expect(page.locator("main [data-platform]")).toHaveCount(2);
  await expect(
    page.locator("main [data-platform]").first(),
    "the one in use first",
  ).toHaveAttribute("data-platform", "discord");
  await page.locator('main [data-platform="slack"]').click();
  await expect(page).toHaveURL(/platform=slack/);
  const form = page.locator("main #platform-settings");
  await expect(form).toBeVisible();
  const submit = form.locator('button[type="submit"]');
  await expect(submit, "both tokens are required").toBeDisabled();

  const sent: unknown[] = [];
  await page.route(SAVE_PLATFORM, async (route) => {
    sent.push(route.request().postDataJSON());
    await answer(route, {
      ok: false,
      field: "SLACK_BOT_TOKEN",
      message: "Slack Bot Token must start with xoxb-.",
    });
  });
  await page.locator("#platform-field-SLACK_BOT_TOKEN").fill("xapp-pasted-in-the-wrong-field");
  await page.locator("#platform-field-SLACK_APP_TOKEN").fill("xapp-1-smoke");
  await page.locator("#platform-field-SLACK_ALLOWED_USERS").fill("U01SMOKE1");
  await submit.click();
  await expect(page.locator("#platform-field-SLACK_BOT_TOKEN-error")).toBeVisible();
  await expect(page.locator("#platform-field-SLACK_BOT_TOKEN")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(sent[0], "the values go to the server once, the switch on").toMatchObject({
    json: {
      botId: fixtures.ada,
      platform: "slack",
      enabled: true,
      values: {
        SLACK_BOT_TOKEN: "xapp-pasted-in-the-wrong-field",
        SLACK_APP_TOKEN: "xapp-1-smoke",
        SLACK_ALLOWED_USERS: "U01SMOKE1",
      },
      clear: [],
    },
  });
  await capture("messaging-platform-refused", async (each) => {
    await mock(each, { overview: listed });
    await each.route(SAVE_PLATFORM, (route) =>
      answer(route, {
        ok: false,
        field: "SLACK_BOT_TOKEN",
        message: "Slack Bot Token must start with xoxb-.",
      }),
    );
    await open(each, "?platform=slack");
    await each.locator("#platform-field-SLACK_BOT_TOKEN").fill("xapp-wrong");
    await each.locator("#platform-field-SLACK_APP_TOKEN").fill("xapp-1-smoke");
    await each.locator('#platform-settings button[type="submit"]').click();
    await expect(each.locator("#platform-field-SLACK_BOT_TOKEN-error")).toBeVisible();
  });

  // Saved, but the running gateway did not pick it up: the restart that finishes it takes focus.
  const saved = overview({
    restartNeeded: true,
    platforms: [
      slack({
        state: "starting",
        configured: true,
        fields: slack().fields.map((one) =>
          one.secret
            ? { ...one, set: true }
            : one.list
              ? { ...one, set: true, value: "U01SMOKE1" }
              : one,
        ),
      }),
      discord,
    ],
  });
  await page.unroute(SAVE_PLATFORM);
  await page.route(SAVE_PLATFORM, (route) => answer(route, { ok: true, restart: "needed" }));
  await page.unroute(OVERVIEW);
  await page.route(OVERVIEW, (route) => answer(route, saved));
  await page.locator("#platform-field-SLACK_BOT_TOKEN").fill("xoxb-smoke");
  await submit.click();
  await expect(page.locator("main [data-restart]")).toBeFocused();
  await expect(page.locator("#platform-field-SLACK_BOT_TOKEN")).toHaveAttribute(
    "placeholder",
    /.+/,
  );
  await expect(page.locator("#platform-field-SLACK_BOT_TOKEN")).toHaveValue("");

  // Steps waiting for approval there wait until the owner names somebody, by the app's own id.
  const naming = page.locator("main #channel-owner");
  const name = naming.locator('button[type="submit"]');
  await expect(name, "nobody is named without an id").toBeDisabled();
  await page.unroute(SAVE_PLATFORM);
  const named: unknown[] = [];
  await page.route(SAVE_PLATFORM, (route) => {
    named.push(route.request().postDataJSON());
    return answer(route, { ok: true, restart: "needed" });
  });
  await naming.locator("input").fill(" U01SMOKE1 ");
  await name.click();
  await expect(naming.locator("input")).toHaveValue("");
  expect(named, "only the id goes along").toEqual([
    { json: { botId: fixtures.ada, platform: "slack", owner: "U01SMOKE1" } },
  ]);
  await page.unroute(OVERVIEW);
  await page.route(OVERVIEW, (route) => answer(route, { ...saved, owners: { slack: ["U0LEFT"] } }));
  await page.reload();
  await naming.locator('[data-claim-owner="U0LEFT"]').click();
  await expect
    .poll(() => named.at(-1), "the owner says it is their own account")
    .toEqual({
      json: { botId: fixtures.ada, platform: "slack", owner: "U0LEFT", mine: true },
    });
  await naming.locator('[data-remove-owner="U0LEFT"]').click();
  await expect
    .poll(() => named.at(-1), "a name is taken back")
    .toEqual({
      json: { botId: fixtures.ada, platform: "slack", removeOwner: "U0LEFT" },
    });

  await capture("messaging-platform-saved", async (each) => {
    await mock(each, { overview: saved });
    await open(each, "?platform=slack");
    await expect(each.locator("main [data-restart]")).toBeVisible();
    await expect(each.locator("main #platform-switch [role=switch]")).toBeVisible();
  });
  await capture("messaging-platform-member", async (each) => {
    await mock(each, {
      overview: overview({ canManage: false, platforms: [slack({ fields: [] }), discord] }),
    });
    await open(each, "?platform=slack");
    await expect(each.locator("main #platform-settings")).toHaveCount(0);
    await expect(each.locator("main #channel-owner")).toHaveCount(0);
  });
});

test("messaging off, a restart to finish, a member's view, loading and an error", async ({
  page,
  capture,
  stack,
  owner,
  browser,
}) => {
  await mock(page, { overview: overview({ gateway: "stopped" }) });
  await open(page);
  await page.locator("main [data-gateway-start]").click();
  await expect(page.locator("main [data-confirm]")).toBeVisible();
  await capture("messaging-gateway-off", async (each) => {
    await mock(each, { overview: overview({ gateway: "stopped" }) });
    await open(each);
    await each.locator("main [data-gateway-start]").click();
    await expect(each.locator("main [data-confirm]")).toBeVisible();
  });
  await capture("messaging-restart", async (each) => {
    await mock(each, {
      overview: overview({ restartNeeded: true }, { telegram: { ...off, state: "starting" } }),
    });
    await open(each);
    await expect(each.locator("main [data-restart]")).toBeVisible();
  });
  await capture("messaging-member", async (each) => {
    await mock(each, { overview: overview({ canManage: false }) });
    await open(each, "?channel=telegram");
    await expect(each.locator("main [data-telegram-start]")).toHaveCount(0);
  });
  await capture(
    "messaging-loading",
    async (each) => {
      await guard(each);
      await each.route(OVERVIEW, () => undefined);
      await each.goto(`/bots/${fixtures.ada}/messaging`);
      await expect(busy(each)).toBeVisible();
    },
    { ignore: OVERVIEW },
  );
  await capture("messaging-error", async (each) => {
    await guard(each);
    await each.route(OVERVIEW, (route) => route.abort());
    await each.goto(`/bots/${fixtures.ada}/messaging`);
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  });

  // A real member: no setup, no requests, and the server refuses the superadmin's procedures.
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke messaging member");
  const member = await signUp(stack, newCredentials("Smoke messaging member"), token);
  for (const [path, input] of [
    ["messaging/requests", undefined],
    ["messaging/telegramStart", { botId: fixtures.ada, name: "ada" }],
    ["messaging/restartGateway", { botId: fixtures.ada }],
  ] as const) {
    const refused = await rpc(stack, path, input, member).then(
      () => null,
      (error: unknown) => error,
    );
    expect(refused, `${path} is the superadmin's`).toBeInstanceOf(Refused);
  }
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await open(view, "?channel=telegram");
    await expect(view.locator("main [data-telegram-start]")).toHaveCount(0);
    await expect(view.locator("main [data-token-open]")).toHaveCount(0);
  } finally {
    await context.close();
  }
});
