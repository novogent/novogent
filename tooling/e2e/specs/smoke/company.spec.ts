import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

import type { Page, Route } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  policyNow,
  Refused,
  restorePolicy,
  rpc,
  signUp,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { workingFolder } from "../../src/files.ts";
import { waitForNetworkQuiet } from "../../src/network.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The company layer (ADR-024) on the development Hermes: the operating policy every Bot works
// under, the change log with its undo, and a Bot this spec makes that reads the policy in its
// prompt and records a decision through Novogent's Hermes plugin. The approval mode is checked up
// to the request the page sends, because saving it writes Hermes's setting into every Bot of the
// development home. A test puts back every policy change it saved before it ends. Elements are
// found by id, name, role and value, never by translated text.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `ledger-${tag}`;
let testBotId: string;
const SET_POLICY = /\/rpc\/company\/setPolicy/;
const POLICY = /\/rpc\/company\/policy$/;
const AUDIT = /\/rpc\/company\/audit/;
const BOT_TOOLS = /\/rpc\/company\/botTools/;

const run = promisify(execFile);
/** Not the blocking kind: this process would miss the server closing its idle connections. */
const hermes = (...args: string[]) =>
  run("hermes", args, {
    env: { ...process.env, HERMES_HOME: devHermesHome, HERMES_GATEWAY_LOCK_DIR: devHermesLocks },
    timeout: 120_000,
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const form = (page: Page) => page.locator("form#policy");
// The wide page saves from beside its title, outside the form; a phone's Save is in its bar.
const save = (page: Page) => page.locator('button[type="submit"][form="policy"]');
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const changes = (page: Page) => page.locator('main li[id^="change-"]');
const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");

test("a Bot made in Hermes gets the company's tools and rules by itself", async ({
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const outside = `outside-${tag}`;
  let botId: string | undefined;
  try {
    await hermes("profile", "create", outside, "--no-alias");
    // A copy of the main Bot would bring the plugin along.
    expect(existsSync(join(devHermesHome, "profiles", outside, "plugins", "novogent"))).toBe(false);
    const tools = async () => {
      const bots = await rpc(stack, "bots/list", undefined, cookies);
      const made = Array.isArray(bots) ? bots.find((bot) => bot.profileName === outside) : null;
      botId ??= made?.id;
      return botId && rpc(stack, "company/botTools", { botId }, cookies);
    };
    await expect
      .poll(tools, { timeout: 180_000, intervals: [5_000] })
      .toEqual({ on: true, failed: false });
  } finally {
    if (botId)
      await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
    else await hermes("profile", "delete", outside, "--yes");
  }
});

async function openPolicy(page: Page): Promise<void> {
  await page.goto("/company/policy");
  await expect(form(page).locator('[data-level="act"]')).toBeVisible({ timeout: 60_000 });
}

/** The wide page shows one part of the policy at a time; a phone shows every part at once. */
async function show(page: Page, group: "levels" | "closed" | "work" | "safety"): Promise<void> {
  const part = form(page).locator(`[data-group="${group}"]`);
  if (!(await part.isVisible())) return;
  await part.click();
  await expect(part).toHaveAttribute("aria-current", "true");
}

/** Fills a field the wide page shows in place and a phone opens in a sheet from its row. */
async function fill(page: Page, name: string, row: string, value: string): Promise<void> {
  const field = form(page).locator(`[name="${name}"]`);
  if (await field.isVisible()) return field.fill(value);
  await form(page).locator(`[data-edit="${row}"]`).click();
  await field.fill(value);
  await form(page).locator('dialog[open] [data-action="done"]').click();
  await expect(field).toHaveCount(0);
}

const ACT = "Bots settle refunds under ten dollars";
const TOPIC = "Anything said to the press";

/** The edits the first test saves: words for level 1, a limit, an own topic and a topic off. */
async function edit(page: Page): Promise<void> {
  await fill(page, "level-act", "level-act", `${ACT} ${tag}`);
  await fill(page, "spend", "spend", "12.50");
  await show(page, "closed");
  const topic = form(page).locator('input[name="topic"]');
  await topic.fill(`${TOPIC} ${tag}`);
  // Enter in the topic field adds the topic; it does not save the policy around it.
  await topic.press("Enter");
  await expect(topic).toHaveValue("");
  await expect(form(page).locator('li[id^="topic-own-"]')).toHaveCount(1);
  await form(page).locator('li#topic-legal [role="switch"]').click();
}

/** A declared oRPC refusal with data, as the client turns it into an ORPCError. */
const refuse = (route: Route, status: number, code: string, data?: unknown) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ json: { defined: true, code, status, message: code, data } }),
  });

test("the superadmin's policy change is saved, shows in the change log, and is undone there", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const { policy: initial } = await policyNow(stack, cookies);
  try {
    await page.goto("/company");
    await expect(page.locator("main a#company-policy")).toBeVisible({ timeout: 60_000 });
    await capture("company", async (each) => {
      await each.goto("/company");
      await expect(each.locator("main a#company-policy")).toContainText(/\d/, {
        timeout: 60_000,
      });
    });
    await page.locator("main a#company-policy").click();
    await expect(form(page).locator('textarea[name="level-act"]')).toBeVisible({ timeout: 60_000 });
    await expect(save(page), "nothing to save before a change").toBeDisabled();
    await capture("policy", openPolicy);

    const audit = await rpc(stack, "company/audit", { limit: 1 }, cookies);
    if (isRecord(audit) && Array.isArray(audit.entries) && audit.entries.length === 0) {
      await capture("changes-empty", async (each) => {
        await each.goto("/settings/changes");
        await expect(each.locator("#changes-empty")).toBeVisible({ timeout: 60_000 });
      });
    } else
      unreached(info, "changes-empty", "an earlier test of this run already changed the policy");

    // A limit that is not an amount says so and holds the save back.
    await form(page).locator('input[name="spend"]').fill("twelve");
    await expect(form(page).locator('input[name="spend"]')).toHaveAttribute("aria-invalid", "true");
    await expect(save(page)).toBeDisabled();

    await edit(page);
    await expect(save(page)).toBeEnabled();
    await capture("policy-edited", async (each) => {
      await openPolicy(each);
      await edit(each);
    });
    await save(page).click();
    // A save applies the policy to every Bot, one Hermes command each, so it waits like a turn.
    await expect(page.locator('[data-policy-status="saved"]')).toBeVisible({ timeout: 60_000 });
    await expect(save(page), "the saved policy is the form's new start").toBeDisabled();
    // The page's side card lists the change first, with its Undo and how far it reached.
    const recent = page.locator('[data-recent-changes="policy-history"]');
    await expect(recent.locator("li").first().locator('[data-action="undo"]')).toBeVisible({
      timeout: 60_000,
    });
    await expect(recent.locator("[data-policy-reach]")).toBeVisible();

    const { policy: saved } = await policyNow(stack, cookies);
    expect(saved).toMatchObject({
      levels: { act: `${ACT} ${tag}` },
      spendLimitCents: 1250,
      // The approval mode is not part of this change.
      approvalMode: initial.approvalMode,
    });
    expect(saved.closedList).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "legal", on: false }),
        expect.objectContaining({ text: `${TOPIC} ${tag}`, on: true }),
      ]),
    );

    await form(page).locator('a[href="/settings/changes"]').first().click();
    const latest = changes(page).first();
    await expect(latest.locator("button")).toBeVisible({ timeout: 60_000 });
    await capture("changes", async (each) => {
      await each.goto("/settings/changes");
      await expect(changes(each).first().locator("button")).toBeVisible({ timeout: 60_000 });
    });
    const undone = (await latest.getAttribute("id")) ?? "";
    await latest.locator("button").click();
    // Undoing a policy applies the earlier one to every Bot, as long as the save took.
    await expect(toast(page).last()).toBeVisible({ timeout: 60_000 });
    // The undo is a change of its own; the change it reversed can no longer be undone.
    // A full page of the log keeps its length, so the rows are told apart by their id.
    await expect(changes(page).nth(1)).toHaveAttribute("id", undone);
    await expect(changes(page).nth(1).locator("button")).toHaveCount(0);
    expect((await policyNow(stack, cookies)).policy).toEqual(initial);
  } finally {
    await restorePolicy(stack, cookies, initial);
  }
});

test("a Bot's chat shows its team from the chart: a member's lead opens the lead's chat, a lead lists its team, and the main Bot shows none though it leads one", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const chart = (await rpc(stack, "organization/chart", undefined, cookies)) as {
    members: { key: string; name: string; reportsTo: string | null }[];
  };
  const member = (key: string) => chart.members.find((each) => each.key === key);
  const lines = [`bot:${fixtures.ada}`, `bot:${fixtures.bora}`].map((key) => ({
    key,
    reportsTo: member(key)?.reportsTo ?? null,
  }));
  const team = (each: Page) => each.locator('[data-chat-tray] [data-tray-part="team"]');
  await rpc(
    stack,
    "organization/set",
    { key: `bot:${fixtures.bora}`, reportsTo: `bot:${fixtures.main}` },
    cookies,
  );
  await rpc(
    stack,
    "organization/set",
    { key: `bot:${fixtures.ada}`, reportsTo: `bot:${fixtures.bora}` },
    cookies,
  );
  try {
    await page.goto(`/bots/${fixtures.ada}`);
    await expect(team(page)).toContainText(member(`bot:${fixtures.bora}`)?.name ?? "bora", {
      timeout: 60_000,
    });
    await expect(team(page)).toHaveAttribute("aria-expanded", "false");
    await team(page).press("Enter");
    await expect(team(page)).toHaveAttribute("aria-expanded", "true");
    await capture("team-lead", async (each) => {
      await each.goto(`/bots/${fixtures.ada}`);
      await team(each).click({ timeout: 60_000 });
      await expect(each.locator(`[data-team-member="bot:${fixtures.bora}"]`)).toBeVisible();
    });
    await page.locator(`[data-team-member="bot:${fixtures.bora}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}$`));

    await expect(team(page), "a lead under a lead names its own").toContainText(
      member(`bot:${fixtures.main}`)?.name ?? "default",
      { timeout: 60_000 },
    );
    await team(page).click();
    await expect(
      page.locator(`[data-team-member="bot:${fixtures.ada}"]`),
      "and lists its team",
    ).toHaveAttribute("href", `/bots/${fixtures.ada}`);

    await page.goto(`/bots/${fixtures.main}`);
    await expect(composer(page)).toBeVisible({ timeout: 60_000 });
    await waitForNetworkQuiet(page);
    await expect(team(page), "the main Bot shows no team").toHaveCount(0);
  } finally {
    for (const line of lines) await rpc(stack, "organization/set", line, cookies);
  }
});

test("the owner keeps back a share of every subscription, and the choice is saved", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const { policy: initial } = await policyNow(stack, cookies);
  const reserve = form(page).locator('[data-section="reserve"]');
  try {
    await openPolicy(page);
    await expect(reserve.locator('input[value="0"]'), "off until an owner sets it").toBeChecked();
    await reserve.locator('label:has(input[type="radio"][value="25"])').click();
    await save(page).click();
    await expect(page.locator('[data-policy-status="saved"]')).toBeVisible({ timeout: 60_000 });
    expect((await policyNow(stack, cookies)).policy.planReserve).toBe(25);
    await page.reload();
    await expect(reserve.locator('input[value="25"]')).toBeChecked({ timeout: 60_000 });
  } finally {
    await restorePolicy(stack, cookies, initial);
  }
});

test("the approval mode reaches the request the page sends, and a refused save says why", async ({
  page,
  capture,
}) => {
  let sent: unknown = null;
  await page.route(SET_POLICY, async (route) => {
    sent = route.request().postDataJSON();
    await route.abort();
  });
  await openPolicy(page);
  await show(page, "safety");
  await form(page).locator('label:has(input[type="radio"][value="smart"])').click();
  await expect(form(page).locator('input[type="radio"][value="smart"]')).toBeChecked();
  await save(page).click();
  await expect(toast(page).last()).toBeVisible();
  const body = isRecord(sent) && isRecord(sent.json) ? sent.json : null;
  expect(body?.policy, "the page asks for the mode it shows").toMatchObject({
    approvalMode: "smart",
  });

  // A policy longer than a Bot's prompt takes is refused with its length, shown at the list.
  const tooLong = async (each: Page) => {
    await each.route(SET_POLICY, (route) =>
      refuse(route, 422, "TOO_LONG", { chars: 4321, max: 4000 }),
    );
    await openPolicy(each);
    await show(each, "closed");
    await form(each).locator('li#topic-spending [role="switch"]').click();
    await save(each).click();
    await expect(form(each).locator('[role="alert"]')).toBeVisible();
  };
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await tooLong(page);
  await capture("policy-too-long", tooLong);

  const loadError = async (each: Page) => {
    await each.route(POLICY, (route) => route.abort());
    await each.goto("/company/policy");
    await expect(each.locator('main [role="alert"] button')).toBeVisible({ timeout: 60_000 });
  };
  await capture("policy-error", loadError);
  const logError = async (each: Page) => {
    await each.route(AUDIT, (route) => route.abort());
    await each.goto("/settings/changes");
    await expect(each.locator('main [role="alert"] button')).toBeVisible({ timeout: 60_000 });
  };
  await capture("changes-error", logError);
});

test("a member reads the policy but cannot change it, and the change log is an owner's", async ({
  browser,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke company member");
  const member = await signUp(stack, newCredentials("Smoke company member"), token);
  const { policy: initial } = await policyNow(stack, cookies);
  const { policy, updatedAt } = await policyNow(stack, member);
  const refused = await rpc(
    stack,
    "company/setPolicy",
    { policy: { ...policy, spendLimitCents: 1 }, updatedAt },
    member,
  ).then(
    () => null,
    (error: unknown) => error,
  );
  expect(refused instanceof Refused ? refused.status : refused).toBe(403);
  expect((await policyNow(stack, cookies)).policy).toEqual(policy);

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openPolicy(view);
    await expect(form(view).locator('textarea[name="level-act"]')).toBeDisabled();
    await expect(form(view).locator('input[name="spend"]')).toBeDisabled();
    await expect(save(view), "a member is offered no save").toHaveCount(0);
    for (const group of ["closed", "work", "safety"] as const) {
      await show(view, group);
      await expect(form(view).locator('input[name="topic"]')).toHaveCount(0);
      await expect(form(view).locator('[role="switch"]:not([disabled])')).toHaveCount(0);
      await expect(form(view).locator('input[type="radio"]:not(:disabled)')).toHaveCount(0);
    }
    await view.goto("/settings/changes");
    await expect(view.locator("#changes-owner")).toBeVisible({ timeout: 60_000 });
    await expect(changes(view), "a member reads no change").toHaveCount(0);
  } finally {
    await context.close();
    await restorePolicy(stack, cookies, initial);
  }
  unreached(
    info,
    "policy-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
});

test("a new Bot works under the policy, follows a change in its open chat, and records a decision", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const { policy: initial, updatedAt } = await policyNow(stack, cookies);
  testBotId = await createBot(
    stack,
    { profileName, name: `Ledger ${tag}`, hue: 140, role: "Cost analyst", soul: "" },
    cookies,
  );
  try {
    expect(await rpc(stack, "company/botTools", { botId: testBotId }, cookies)).toEqual({
      on: true,
      failed: false,
    });
    await page.goto(`/bots/${testBotId}`);
    await expect(composer(page)).toBeVisible({ timeout: 60_000 });
    const say = async (text: string) => {
      await composer(page).fill(text);
      const sent = page.waitForResponse(/\/rpc\/bots\/send$/);
      await composer(page).press("Enter");
      expect((await sent).ok()).toBe(true);
      const message = log(page).getByText(text, { exact: true }).last();
      await expect(message).toBeVisible();
      // The outgoing row appears before its reply. Sending during that gap redirects the turn.
      const reply = message.locator("xpath=following::article[1]");
      await expect(reply).toBeVisible({ timeout: 120_000 });
      await expect(reply).not.toHaveAttribute("aria-busy", "true", { timeout: 120_000 });
      await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 120_000 });
    };
    const limit = (Number(initial.spendLimitCents) / 100).toFixed(2);
    // The first message carries every note Novogent adds for the Bot, here beside a picture: the
    // chat reads the stored message back as the person's words and picture alone.
    await page.locator('form:has(#composer) input[type="file"]').setInputFiles([
      {
        name: "dot.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
      },
    ]);
    await expect(page.locator('form:has(#composer) [role="status"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    await say(`What may I spend [[scenario: recall without a person]]`);
    await expect(log(page).locator("article").last()).toContainText(`$${limit}`);
    await page.reload();
    const first = log(page).locator('[data-role="user"]').filter({ hasText: "What may I spend" });
    await expect(first.locator("img")).toBeVisible({ timeout: 60_000 });
    await expect(first).not.toContainText("novogent-");
    await say("What is your job? [[scenario: recall your assigned role]]");
    await expect(log(page).locator("article").last()).toContainText(
      'Your assigned role is "Cost analyst"',
    );
    await say("How do you decide? [[scenario: recall missed opportunity]]");
    await expect(log(page).locator("article").last()).toContainText(
      "Check assumptions against evidence",
    );
    await say("How long? [[scenario: recall three short sentences]]");
    await expect(log(page).locator("article").last()).toContainText("unless asked for detail");

    // A saved change reaches the Bot Chat that is already open, from its next message on.
    await rpc(
      stack,
      "company/setPolicy",
      { policy: { ...initial, spendLimitCents: 1234, advice: "asked" }, updatedAt },
      cookies,
      120_000,
    );
    await say(`And now [[scenario: recall without a person]]`);
    await expect(log(page).locator("article").last()).toContainText("$12.34");
    await say("And advice? [[scenario: recall add no tip]]");
    await expect(log(page).locator("article").last()).toContainText("Always name errors");
    await restorePolicy(stack, cookies, initial);

    // Hermes lists the company tools behind its tool search by their first sentence, uncut.
    await say(`Can you escalate [[scenario: tools escalate]]`);
    await expect(log(page).locator("article").last()).toContainText(
      "I can find the tool escalate: Bring a decision on the policy's closed list to the company's people.",
    );
    // A line on the organization chart reaches the open chat as the Bot's place.
    const chart = (await rpc(stack, "organization/chart", undefined, cookies)) as {
      members: { key: string; superadmin: boolean }[];
    };
    const ownerKey = chart.members.find((member) => member.superadmin)?.key;
    await rpc(stack, "organization/set", { key: `bot:${testBotId}`, reportsTo: ownerKey }, cookies);
    // The desk rebuilds the Bot's prompt after the save returns, so a turn may come before it.
    await expect(async () => {
      await say(`Whom do you report to [[scenario: recall you report to]]`);
      await expect(log(page).locator("article").last()).toContainText(
        `You report to "${owner.name}", a person.`,
        { timeout: 5_000 },
      );
    }).toPass({ timeout: 120_000 });

    // Novogent's guide stands whole in the Bot's instructions, with the references to read when.
    await say("What if I am away? [[scenario: recall person may be away]]");
    await expect(log(page).locator("article").last()).toContainText(
      "Never ask them to unlock their desktop",
    );

    // A page the Bot checks before it sends it is drawn by this open app, out of sight, and the
    // figures of both themes reach the Bot in the same turn.
    const board = join(workingFolder(), "bots", testBotId, `wide-${tag}.html`);
    await say(`Draw the board [[scenario: check-page ${board}]]`);
    const checked = log(page).locator("article").last();
    await expect(checked).toContainText(/at 343 px wide in the light theme it is \d+ px wider/);
    await expect(checked).toContainText(/at 343 px wide in the dark theme it is \d+ px wider/);
    await expect(checked).toContainText("Drawn at a phone's width in light and dark");
    await expect(page.locator("[data-page-drawing]"), "nothing is left on the page").toHaveCount(0);

    await say(`Pick the host [[scenario: decide Chose the cheaper host ${tag}]]`);
    const answer = log(page).locator("article").last();
    await expect(answer).toContainText(/"recorded":\s*true/);
    await expect(answer).toContainText(`"bot": "${testBotId}"`);

    // Turned off in Hermes, the plugin stays off, and the Bot's page asks nothing of anybody.
    await hermes("-p", profileName, "plugins", "disable", "novogent");
    const notice = (each: Page) => each.locator('[data-company-tools="off"]');
    const tools = page.waitForResponse((response) => BOT_TOOLS.test(response.url()));
    await page.goto(`/bots/${testBotId}/about`);
    expect(await (await tools).json()).toMatchObject({ json: { on: false, failed: false } });
    await expect(notice(page)).toHaveCount(0);

    // Only a Bot the server could not bring in by itself says so; the button tries again.
    const openAbout = async (each: Page) => {
      await each.route(BOT_TOOLS, (route) =>
        route.fulfill({ json: { json: { on: false, failed: true } } }),
      );
      await each.goto(`/bots/${testBotId}/about`);
      await expect(notice(each)).toBeVisible({ timeout: 60_000 });
    };
    await openAbout(page);
    await capture("bot-outside-company", openAbout);
    await notice(page).locator("button").click();
    await expect(notice(page)).toHaveCount(0, { timeout: 120_000 });
    await expect(toast(page).last()).toBeVisible();
    expect(await rpc(stack, "company/botTools", { botId: testBotId }, cookies)).toEqual({
      on: true,
      failed: false,
    });
  } finally {
    await restorePolicy(stack, cookies, initial);
    await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
      () => undefined,
    );
  }
});
