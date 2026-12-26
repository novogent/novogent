import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  policyNow,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// Held sends (ADR-024) on the development Hermes with the fake model. A company starts with them off:
// a spec Bot's message to an outside A2A agent (a stand-in on loopback that keeps what it gets) goes
// straight out and is recorded. The superadmin turns them on, and a message waits as a draft in the
// chat and under Decisions. A cancelled draft never reaches the peer, a sent one reaches it exactly
// once when the Bot makes the call again, and the same call after that waits as a new draft. An
// invited member reads the switch and cannot change it. Undoing the change in the change log lets
// sends out again. Elements are found by id, name, value and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `envoy-${tag}`;
let testBotId: string;
const PERSON = `Smoke sends ${tag}`;
const hermesEnv = {
  ...process.env,
  HERMES_HOME: devHermesHome,
  HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
};
const HOLD_FILE = join(devHermesHome, "novogent", "held-sends.json");

const CHECK_FILE = join(devHermesHome, "novogent", "check-sends.json");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Every message text the stand-in peer received, in order. */
const received: string[] = [];
let peer: Server | undefined;
let member: StateCookie[] = [];

/** Collects every `text` part under an A2A message. */
function textsOf(message: unknown): string[] {
  if (!isRecord(message) || !Array.isArray(message.parts)) return [];
  return message.parts.flatMap((part) =>
    isRecord(part) && typeof part.text === "string" ? [part.text] : [],
  );
}

/** A loopback A2A agent with no card: it answers SendMessage with "Received." and keeps the text. */
async function startPeer(): Promise<string> {
  const server = createServer((request, response) => {
    if (request.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      let call: unknown = null;
      try {
        call = JSON.parse(body);
      } catch {
        call = null;
      }
      const params = isRecord(call) && isRecord(call.params) ? call.params : {};
      received.push(...textsOf(params.message));
      response.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: isRecord(call) ? (call.id ?? null) : null,
          result: {
            message: { role: "ROLE_AGENT", messageId: `m-${tag}`, parts: [{ text: "Received." }] },
          },
        }),
      );
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  peer = server;
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

const holdFile = (): unknown => JSON.parse(readFileSync(HOLD_FILE, "utf8"));

interface Draft {
  id: string;
  kind: string;
  status: string;
  detail: string | null;
  choice: string | null;
  delivered: boolean;
}

function asDraft(value: unknown): Draft {
  if (!isRecord(value) || typeof value.id !== "string") throw new Error("Not a decision.");
  return {
    id: value.id,
    kind: String(value.kind),
    status: String(value.status),
    detail: typeof value.detail === "string" ? value.detail : null,
    choice: typeof value.choice === "string" ? value.choice : null,
    delivered: value.delivered === true,
  };
}

async function draftsOf(stack: StackUrls, cookies: readonly StateCookie[]): Promise<Draft[]> {
  const page = await rpc(stack, "company/decisions", { bot: testBotId, limit: 50 }, cookies);
  const list = isRecord(page) && Array.isArray(page.decisions) ? page.decisions : [];
  return list.map(asDraft).filter((each) => each.kind === "draft");
}

/** The waiting draft that holds `words`, once the plugin has held the send. */
async function waitingDraft(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  words: string,
  besides: readonly string[] = [],
): Promise<Draft> {
  let found: Draft | undefined;
  await expect
    .poll(
      async () => {
        found = (await draftsOf(stack, cookies)).find(
          (each) =>
            each.status === "pending" && each.detail === words && !besides.includes(each.id),
        );
        return found !== undefined;
      },
      { timeout: 120_000, message: `the send "${words}" waits as a draft` },
    )
    .toBe(true);
  if (!found) throw new Error(`No draft holds ${words}.`);
  return found;
}

const draftNow = async (stack: StackUrls, cookies: readonly StateCookie[], id: string) =>
  asDraft(await rpc(stack, "company/decision", { id }, cookies));

const delivered = (stack: StackUrls, cookies: readonly StateCookie[], id: string) =>
  expect
    .poll(async () => (await draftNow(stack, cookies, id)).delivered, {
      timeout: 120_000,
      message: "the person's choice reaches the Bot",
    })
    .toBe(true);

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const settled = (page: Page) =>
  expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });
const card = (page: Page, id: string) =>
  log(page).locator(`[data-event="draft"][data-decision="${id}"]`);
const form = (page: Page) => page.locator("form#policy");
const holdSwitch = (page: Page) => page.locator('#hold-sends [role="switch"]');
const checkSwitch = (page: Page) => page.locator('#check-sends [role="switch"]');
const checkFile = (): unknown => JSON.parse(readFileSync(CHECK_FILE, "utf8"));

async function say(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(log(page).getByText(text, { exact: true }).last()).toBeVisible({ timeout: 30_000 });
  await settled(page);
}

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

async function openPolicy(page: Page): Promise<void> {
  await page.goto("/company/policy");
  await expect(form(page).locator('[data-level="act"]')).toBeVisible({ timeout: 60_000 });
  // The wide page shows one part of the policy at a time; a phone shows every part at once.
  const safety = form(page).locator('[data-group="safety"]');
  if (await safety.isVisible()) await safety.click();
  await expect(holdSwitch(page)).toBeVisible();
}

const quote = (words: string) => `Send it [[scenario: send partner|${words}]]`;

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const url = await startPeer();
  testBotId = await createBot(
    stack,
    { profileName, name: `Envoy ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  // Only this spec's Bot learns the stand-in peer; Hermes serves its A2A tools once one is named.
  execFileSync("hermes", ["-p", profileName, "config", "set", "a2a_agents.partner.url", url], {
    env: hermesEnv,
    stdio: "ignore",
    timeout: 60_000,
  });
  await rpc(
    stack,
    "abilities/setTool",
    { botId: testBotId, name: "a2a", on: true },
    cookies,
    120_000,
  );
  const token = await createInvitationToken(stack, cookies, PERSON);
  member = await signUp(stack, newCredentials(PERSON), token);
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const current = await policyNow(stack, cookies).catch(() => null);
  if (current?.policy.holdSends)
    await rpc(
      stack,
      "company/setPolicy",
      { policy: { ...current.policy, holdSends: false }, updatedAt: current.updatedAt },
      cookies,
      120_000,
    );
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
  await new Promise<void>((done) => (peer ? peer.close(() => done()) : done()));
});

test("a company starts with sends going out, each recorded; the owner holds them, and a member cannot", async ({
  page,
  browser,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const { policy: initial } = await policyNow(stack, cookies);
  expect(initial.holdSends).toBe(false);
  // The file Novogent's plugin reads in every Bot's sessions follows the policy.
  expect(holdFile()).toEqual({ hold: false });
  const open = `A note that goes straight out ${tag}.`;
  await openChat(page);
  await say(page, quote(open));
  await expect
    .poll(() => received.at(-1), { timeout: 120_000, message: "the send reaches the peer" })
    .toBe(open);
  const recorded = (await draftsOf(stack, cookies)).find((each) => each.detail === open);
  expect(recorded, "a send that went out is recorded").toMatchObject({ status: "settled" });
  received.length = 0;

  await openPolicy(page);
  // The check of what a send names is a switch of its own, off until an owner wants it. A save
  // leaves the open part of the policy where it is, so the next switch is pressed right after.
  const saveCheck = async (on: boolean) => {
    await checkSwitch(page).click();
    await expect(checkSwitch(page)).toHaveAttribute("aria-checked", String(on));
    await page.locator('button[type="submit"][form="policy"]').click();
    await expect.poll(checkFile, { timeout: 30_000 }).toEqual({ check: on });
    await expect(page.locator('[data-policy-status="saved"]')).toBeVisible({ timeout: 30_000 });
  };
  expect(checkFile()).toEqual({ check: false });
  await saveCheck(true);
  await saveCheck(false);

  // Held last: only the policy's latest change can be undone in the change log below.
  await expect(holdSwitch(page)).toHaveAttribute("aria-checked", "false");
  await holdSwitch(page).focus();
  await page.keyboard.press("Space");
  await expect(holdSwitch(page)).toHaveAttribute("aria-checked", "true");
  await page.locator('button[type="submit"][form="policy"]').click();
  await expect(page.locator('[data-policy-status="saved"]')).toBeVisible({ timeout: 30_000 });
  expect((await policyNow(stack, cookies)).policy).toEqual({ ...initial, holdSends: true });
  expect(holdFile()).toEqual({ hold: true });
  unreached(
    info,
    "chat-step-looks-again",
    "the fake model's words come from the person's message, which is a source; test_sources.py holds an unread link",
  );
  await capture("policy-sends", async (each) => {
    await openPolicy(each);
    await expect(holdSwitch(each)).toHaveAttribute("aria-checked", "true");
  });

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openPolicy(view);
    await expect(holdSwitch(view)).toHaveAttribute("aria-checked", "true");
    await expect(holdSwitch(view)).toBeDisabled();
  } finally {
    await context.close();
  }
  unreached(
    info,
    "policy-sends-member",
    "asserted above but not captured: the capture contexts are signed in as the owner",
  );
});

test("a held send waits as a draft; a cancelled one never goes out and a sent one goes out once", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const first = `Our quote is $1,200 ${tag}.`;
  const second = `Our second offer ${tag}.`;
  await openChat(page);

  // The send is held: a draft card in the chat with the words, and nothing at the peer.
  await say(page, quote(first));
  const held = await waitingDraft(stack, cookies, first);
  await expect(card(page, held.id)).toHaveAttribute("data-state", "waiting", { timeout: 30_000 });
  await expect(card(page, held.id).locator('button[name="answer"]')).toHaveCount(2);
  // It is drawn as the message it is: who gets it, then its words.
  await expect(card(page, held.id).locator('[data-held="message"] dd')).toHaveText("partner");
  await expect(card(page, held.id).locator("blockquote")).toHaveText(first);
  // The server's words reach the Bot through the plugin, not the plugin's own fallback.
  await expect(log(page).locator("article").last()).toContainText("Held as a draft for a person");
  expect(received, "a held send does not reach the peer").toEqual([]);
  // The Bot names a gap, which stands under the message; it named no source, so none is claimed.
  const basis = JSON.stringify({ id: held.id, unsure: ["the delivery date"] });
  await say(page, `Say what it rests on [[scenario: action company.explainDraft|${basis}]]`);
  await expect(card(page, held.id).locator("[data-draft-unsure]")).toContainText(
    "the delivery date",
    { timeout: 30_000 },
  );
  await expect(card(page, held.id).locator("[data-draft-based-on]")).toHaveCount(0);
  await capture("chat-draft", async (each) => {
    await openChat(each);
    await expect(card(each, held.id)).toHaveAttribute("data-state", "waiting", {
      timeout: 60_000,
    });
  });

  // Under Decisions, and on its own page with the message and the two choices.
  await page.goto("/company/decisions");
  await expect(page.locator(`a#decision-${held.id}`)).toBeVisible({ timeout: 60_000 });
  await page.locator(`a#decision-${held.id}`).click();
  await expect(page.locator("#option-send")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#option-cancel")).toBeVisible();
  await expect(page.locator("main blockquote, main").first()).toContainText(first);
  await capture("decision-draft", async (each) => {
    await each.goto(`/company/decisions/${held.id}`);
    await expect(each.locator("#option-send")).toBeVisible({ timeout: 60_000 });
  });

  // A second send is cancelled with a note on its page: the Bot is told, the peer gets nothing.
  await openChat(page);
  await say(page, quote(second));
  const dropped = await waitingDraft(stack, cookies, second, [held.id]);
  await page.goto(`/company/decisions/${dropped.id}`);
  await page.locator('input[name="decision-note"]').fill("Too early");
  await page.locator("#option-cancel").focus();
  await page.keyboard.press("Enter");
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  await delivered(stack, cookies, dropped.id);
  expect((await draftNow(stack, cookies, dropped.id)).choice).toBe("cancel");
  await openChat(page);
  await expect(card(page, dropped.id)).toHaveAttribute("data-state", "answered", {
    timeout: 60_000,
  });
  await expect(log(page).locator("article").last()).toContainText("cancelled your held draft", {
    timeout: 120_000,
  });
  await settled(page);
  expect(received, "a cancelled draft never reaches the peer").toEqual([]);

  // The first is sent from its chat card: the Bot makes that call again, and it goes out once.
  await card(page, held.id).locator('button[name="answer"][value="send"]').click();
  await expect(card(page, held.id)).toHaveAttribute("data-state", "answered", { timeout: 30_000 });
  await delivered(stack, cookies, held.id);
  // The Bot's reply quotes the peer's answer, or says why the call did not go out.
  await expect(log(page).locator("article").last()).toContainText("Received.", {
    timeout: 120_000,
  });
  await settled(page);
  expect(received, "the sent draft reaches the peer once").toEqual([first]);
  await capture("chat-draft-sent", async (each) => {
    await openChat(each);
    await expect(card(each, held.id)).toHaveAttribute("data-state", "answered", {
      timeout: 60_000,
    });
  });

  // The same call once more is not the one the person sent: it waits as a new draft.
  await say(page, quote(first));
  const again = await waitingDraft(stack, cookies, first, [held.id]);
  expect(received, "a sent draft lets its call out only once").toEqual([first]);

  // It waits in a phone's Hub too, with its words, and is cancelled there in place.
  const inHub = (each: Page) =>
    each.locator(`section#hub-waiting [data-event="draft"][data-decision="${again.id}"]`);
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/company");
  await expect(inHub(page)).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
  await expect(inHub(page).locator("blockquote")).toHaveText(first);
  await capture("hub-draft", async (each) => {
    await each.setViewportSize({ width: 390, height: 844 });
    await each.goto("/company");
    await expect(inHub(each)).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
  });
  // Cancel asks what should change, and nothing written only cancels.
  await inHub(page).locator('button[name="answer"][value="cancel"]').click();
  await expect(inHub(page).locator('textarea[name="draft-change"]')).toBeFocused();
  await inHub(page).locator('button[name="cancel-draft"]').click();
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  await expect(inHub(page)).toHaveCount(0, { timeout: 30_000 });
  if (wide) await page.setViewportSize(wide);
  await delivered(stack, cookies, again.id);
  expect((await draftNow(stack, cookies, again.id)).choice).toBe("cancel");

  // The policy page counts what became of them; so few say nothing of a share.
  await openPolicy(page);
  const count = page.locator(`[data-send-count="${testBotId}"]`);
  await expect(count).toBeVisible({ timeout: 30_000 });
  const trust = await rpc(stack, "company/sendTrust", undefined, cookies);
  const counts = isRecord(trust) && Array.isArray(trust.counts) ? trust.counts : [];
  expect(counts.find((each) => isRecord(each) && each.botId === testBotId)).toMatchObject({
    unchanged: 1,
    changed: 1,
    cancelled: 1,
    waiting: 0,
  });
  unreached(
    info,
    "for-you-send-trust",
    "the suggestion needs twenty drafts decided over fourteen days, which the API test writes",
  );
});

test("undoing the change in the change log lets sends out again", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();

  const audit = await rpc(stack, "company/audit", { limit: 20 }, cookies);
  const entries = isRecord(audit) && Array.isArray(audit.entries) ? audit.entries : [];
  const change = entries.find(
    (each) =>
      isRecord(each) &&
      each.subject === "policy" &&
      each.undone === false &&
      Array.isArray(each.fields) &&
      each.fields.includes("holdSends"),
  );
  if (!isRecord(change) || typeof change.id !== "string")
    throw new Error("The change log lacks the change that held sends.");

  await page.goto("/settings/changes");
  const row = page.locator(`li#change-${change.id}`);
  await expect(row.locator('[data-action="undo"]')).toBeVisible({ timeout: 60_000 });
  await row.locator('[data-action="undo"]').click();
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  expect((await policyNow(stack, cookies)).policy.holdSends).toBe(false);
  expect(holdFile()).toEqual({ hold: false });
});

test("what Bots never do is refused with nobody asked, shown by an example, and undone", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const rules = page.locator("section#never");
  const sheet = page.locator("[data-never-form]");
  const words = `Our last offer ${tag}.`;
  received.length = 0;
  const waiting = (await draftsOf(stack, cookies)).length;

  // The owner forbids one address, then every message; the first says nothing of the peer.
  await openPolicy(page);
  await rules.locator('[data-action="add-never"]').click();
  await sheet.locator('textarea[name="addresses"]').fill("Anna <Anna@Buyer.example>");
  await expect(sheet.locator("[data-never-sentence]")).toContainText("anna@buyer.example");
  await sheet.locator('[data-action="save-never"]').click();
  await expect(rules.locator("[data-never]")).toHaveCount(1, { timeout: 30_000 });

  // The check itself answers: that address in a list is refused, another one goes through.
  await rules.locator('[data-action="try-never"]').click();
  const example = page.locator("[data-never-example]");
  const ask = async (to: string, answer: "goes" | "refused") => {
    await example.locator('input[name="example-to"]').fill(to);
    await example.locator('[data-action="run-never-example"]').click();
    await expect(example.locator(`[data-never-answer="${answer}"]`)).toBeVisible({
      timeout: 30_000,
    });
  };
  await ask("Bora <bora@partner.example>, Anna <anna@buyer.example>", "refused");
  await ask("bora@partner.example", "goes");
  await page.keyboard.press("Escape");

  await rpc(
    stack,
    "neverRules/add",
    { bots: [testBotId], what: "send", connection: null, tool: null, to: "anyone", addresses: [] },
    cookies,
  );
  await openChat(page);
  await say(page, quote(words));
  await expect(log(page).locator("article").last()).toContainText("never send a message", {
    timeout: 120_000,
  });
  expect(received, "a forbidden message never reaches the peer").toEqual([]);
  expect(await draftsOf(stack, cookies), "nobody is asked for it").toHaveLength(waiting);

  // Only its undo brings a rule back after a person took it away.
  await openPolicy(page);
  await expect(rules.locator("[data-never]")).toHaveCount(2, { timeout: 30_000 });
  await rules.locator('[data-action="remove-never"]').last().click();
  await expect(rules.locator("[data-never]")).toHaveCount(1, { timeout: 30_000 });
  await toast(page).last().locator("button[data-button]").click();
  await expect(rules.locator("[data-never]")).toHaveCount(2, { timeout: 30_000 });
  for (const left of [1, 0]) {
    await rules.locator('[data-action="remove-never"]').first().click();
    await expect(rules.locator("[data-never]")).toHaveCount(left, { timeout: 30_000 });
  }
});
