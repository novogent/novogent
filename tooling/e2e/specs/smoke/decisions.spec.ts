import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import type { Page, Worker } from "@playwright/test";

import { createBot, rpc, type StateCookie } from "../../src/account.ts";
import { chooseChromium } from "../../src/browser.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import {
  browserKeys,
  fakePushManager,
  forgetDevices,
  pushService,
  turnOnNotes,
} from "../../src/push.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// Decisions and escalations (ADR-024) on the development Hermes with the fake model. A spec Bot
// escalates through Novogent's Hermes plugin; the person answers in the chat, on the Decisions
// screen and from a notification button, and nobody answers one so its silence default applies, or
// so it stays open where it would spend.
// Each answer reaches the Bot's chat as a turn and a linked Kanban card as a comment and a move
// back to ready. Cards are made unassigned on the development board, so no worker takes them.
// Elements are found by id, name, value and data attributes, never by translated text.

const chromium = chooseChromium();
test.use({
  // The notification test runs the app's real service worker; captures cannot (the harness blocks them).
  serviceWorkers: "allow",
  // The worker's notes stay inside the test browser instead of reaching this machine's desktop.
  launchOptions: {
    ...(chromium.executablePath ? { executablePath: chromium.executablePath } : {}),
    args: ["--disable-features=NativeNotifications,SystemNotifications"],
    env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: "unix:path=/nonexistent" },
  },
});
test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `judge-${tag}`;
let testBotId: string;
const hermesEnv = {
  ...process.env,
  HERMES_HOME: devHermesHome,
  HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
};
const cards: string[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** An unassigned card on the development board, for an escalation to block. */
function makeCard(title: string): string {
  const made: unknown = JSON.parse(
    execFileSync("hermes", ["kanban", "create", title, "--created-by", "novogent-e2e", "--json"], {
      env: hermesEnv,
      encoding: "utf8",
      timeout: 60_000,
    }),
  );
  if (!isRecord(made) || typeof made.id !== "string") throw new Error("No card id from Hermes.");
  cards.push(made.id);
  return made.id;
}

function cardNow(id: string): { status: string; comments: string[] } {
  const shown: unknown = JSON.parse(
    execFileSync("hermes", ["kanban", "show", id, "--json"], {
      env: hermesEnv,
      encoding: "utf8",
      timeout: 60_000,
    }),
  );
  if (!isRecord(shown) || !isRecord(shown.task)) throw new Error(`Hermes shows no card ${id}.`);
  const comments = Array.isArray(shown.comments) ? shown.comments : [];
  return {
    status: String(shown.task.status),
    comments: comments.map((each) => (isRecord(each) ? String(each.body) : "")),
  };
}

interface Decision {
  id: string;
  status: string;
  title: string | null;
  choice: string | null;
  delivered: boolean;
  reversedBy: string | null;
  settledBy: { kind: string } | null;
}

function asDecision(value: unknown): Decision {
  if (!isRecord(value) || typeof value.id !== "string") throw new Error("Not a decision.");
  return {
    id: value.id,
    status: String(value.status),
    title: typeof value.title === "string" ? value.title : null,
    choice: typeof value.choice === "string" ? value.choice : null,
    delivered: value.delivered === true,
    reversedBy: typeof value.reversedBy === "string" ? value.reversedBy : null,
    settledBy: isRecord(value.settledBy) ? { kind: String(value.settledBy.kind) } : null,
  };
}

const decisionNow = async (stack: StackUrls, cookies: readonly StateCookie[], id: string) =>
  asDecision(await rpc(stack, "company/decision", { id }, cookies));

/** The decision titled `title`, once the Bot's escalation has made it. */
async function decisionTitled(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  title: string,
): Promise<Decision> {
  let found: Decision | undefined;
  await expect
    .poll(
      async () => {
        const page = await rpc(stack, "company/decisions", { query: title, limit: 10 }, cookies);
        const list = isRecord(page) && Array.isArray(page.decisions) ? page.decisions : [];
        found = list.map(asDecision).find((each) => each.title === title);
        return found !== undefined;
      },
      { timeout: 120_000, message: `the escalation "${title}" is recorded` },
    )
    .toBe(true);
  if (!found) throw new Error(`No decision titled ${title}.`);
  return found;
}

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const settled = (page: Page) =>
  expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });
const escalation = (page: Page, id: string) =>
  log(page).locator(`[data-event="escalation"][data-decision="${id}"]`);
const madeLine = (page: Page, id: string) =>
  log(page).locator(`a[data-wake="decision"][href$="/company/decisions/${id}"]`);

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

async function openDecision(page: Page, id: string): Promise<void> {
  await page.goto(`/company/decisions/${id}`);
  await expect(page.locator("#option-1, #decision-outcome").first()).toBeVisible({
    timeout: 60_000,
  });
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Judge ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
  for (const card of cards)
    try {
      execFileSync("hermes", ["kanban", "archive", card], {
        env: hermesEnv,
        stdio: "ignore",
        timeout: 60_000,
      });
    } catch {
      // A card left on the development board is harmless; the next run makes its own.
    }
});

test("an escalation waits in the chat and under Decisions, and an answer there reaches the chat and its card", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const title = `Renew the plan ${tag}?`;
  const card = makeCard(`Hosting plan ${tag}`);
  await openChat(page);
  await say(page, `Renew it [[scenario: escalate ${title}|30|${card}]]`);
  const { id } = await decisionTitled(stack, cookies, title);

  // Waiting in the chat, with the Bot carrying on and its card parked.
  await expect(escalation(page, id)).toHaveAttribute("data-state", "waiting", { timeout: 30_000 });
  await expect(escalation(page, id).locator('button[name="answer"]')).toHaveCount(2);
  await expect(log(page).locator("article").last()).toContainText(`"id": "${id}"`);
  expect(cardNow(card).status, "the escalation parks its card").toBe("scheduled");
  await capture("chat-escalation", async (each) => {
    await openChat(each);
    await expect(escalation(each, id)).toHaveAttribute("data-state", "waiting", {
      timeout: 60_000,
    });
  });

  // Under Decisions: the company page's row, then the list's waiting section.
  await page.goto("/company");
  await expect(page.locator("a#company-decisions")).toBeVisible({ timeout: 60_000 });
  await page.locator("a#company-decisions").click();
  await expect(page.locator(`a#decision-${id}`)).toBeVisible({ timeout: 60_000 });
  await capture("decisions", async (each) => {
    await each.goto("/company/decisions");
    await expect(each.locator(`a#decision-${id}`)).toBeVisible({ timeout: 60_000 });
  });
  await page.locator(`a#decision-${id}`).click();
  await expect(page.locator("#option-1")).toBeVisible({ timeout: 60_000 });
  await capture("decision-waiting", (each) => openDecision(each, id));

  // Answered by keyboard.
  await page.locator("#option-1").focus();
  await page.keyboard.press("Enter");
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#decision-outcome")).toContainText("Renew for a year", {
    timeout: 30_000,
  });
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).delivered, {
      timeout: 120_000,
      message: "the answer reaches the Bot",
    })
    .toBe(true);
  const after = cardNow(card);
  expect(after.status, "the answer moves the card back to ready").toBe("ready");
  expect(after.comments.join("\n")).toContain(`Decision on "${title}": "Renew for a year"`);
  await capture("decision-answered", (each) => openDecision(each, id));

  // The chat: the escalation reads as answered, then the decision-made line and the Bot's reply.
  await openChat(page);
  await expect(escalation(page, id)).toHaveAttribute("data-state", "answered", { timeout: 60_000 });
  await expect(madeLine(page, id)).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator("article").last()).toContainText("answered your escalation", {
    timeout: 120_000,
  });
  await capture("chat-decision-made", async (each) => {
    await openChat(each);
    await expect(madeLine(each, id)).toBeVisible({ timeout: 60_000 });
  });

  // An earlier case is found by its words; words of no case find nothing.
  const search = async (each: Page, words: string) => {
    await each.goto("/company/decisions");
    // A phone keeps the search behind the bar's button; the wide frame shows the field.
    const field = each.locator('input[name="decision-search"]');
    const find = each.locator('[data-action="find-decision"]');
    await expect(field.or(find).first()).toBeVisible({ timeout: 60_000 });
    if (await find.isVisible()) await find.click();
    await field.fill(words);
  };
  await search(page, `plan ${tag}`);
  await expect(page.locator(`a#decision-${id}`)).toBeVisible({ timeout: 30_000 });
  await capture("decisions-found", async (each) => {
    await search(each, `plan ${tag}`);
    await expect(each.locator(`a#decision-${id}`)).toBeVisible({ timeout: 30_000 });
  });
  await search(page, `payroll ${tag}`);
  await expect(page.locator('a[id^="decision-"]')).toHaveCount(0, { timeout: 30_000 });

  // A reversal changes the answer and reaches the Bot as its own turn.
  await openDecision(page, id);
  await page.locator('input[name="reverse-why"]').fill("The cheaper host has better support");
  await page.locator("#reverse-2").click();
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  let reversal = "";
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).reversedBy ?? "", {
      timeout: 30_000,
    })
    .not.toBe("");
  reversal = (await decisionNow(stack, cookies, id)).reversedBy ?? "";
  await expect
    .poll(async () => (await decisionNow(stack, cookies, reversal)).delivered, { timeout: 120_000 })
    .toBe(true);
  await capture("decision-reversed", (each) => openDecision(each, id));
  await openChat(page);
  await expect(madeLine(page, reversal)).toBeVisible({ timeout: 60_000 });
  // The Bot's reply to the reversal, before the next message: sent earlier, it lands in that turn.
  await expect(log(page).locator("article").last()).toContainText("changed the decision on", {
    timeout: 120_000,
  });
  await settled(page);

  // The Bot's own decision is in the history, and reversing it reaches the Bot too.
  const own = `Chose the cheaper host ${tag}`;
  await say(page, `Pick the host [[scenario: decide ${own}]]`);
  const decided = await decisionTitled(stack, cookies, own);
  await page.goto("/company/decisions");
  await expect(page.locator(`a#decision-${decided.id}`)).toBeVisible({ timeout: 60_000 });
  await openDecision(page, decided.id);
  await page.locator("#decision-reverse button").click();
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(async () => (await decisionNow(stack, cookies, decided.id)).reversedBy ?? "", {
      timeout: 30_000,
    })
    .not.toBe("");
  await expect(page.locator("#decision-reverse")).toHaveCount(0, { timeout: 30_000 });
  // The Bot's reply to this reversal ends before the next test writes to it: a message sent while
  // the reply ends is refused as not taken.
  const ownReversal = (await decisionNow(stack, cookies, decided.id)).reversedBy ?? "";
  await expect
    .poll(async () => (await decisionNow(stack, cookies, ownReversal)).delivered, {
      timeout: 120_000,
    })
    .toBe(true);
  await openChat(page);
  await expect(madeLine(page, ownReversal)).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator("article").last()).toContainText("reversed your decision", {
    timeout: 120_000,
  });
  await settled(page);
});

test("an answer in the chat reaches the Bot, and an escalation without a silence default is refused", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const title = `Sign the lease ${tag}?`;
  await openChat(page);
  await say(page, `The lease [[scenario: escalate ${title}|30]]`);
  const { id } = await decisionTitled(stack, cookies, title);
  await escalation(page, id).locator('button[name="answer"][value="2"]').click();
  await expect(escalation(page, id)).toHaveAttribute("data-state", "answered", { timeout: 30_000 });
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).delivered, { timeout: 120_000 })
    .toBe(true);
  expect((await decisionNow(stack, cookies, id)).choice).toBe("2");
  await openChat(page);
  await expect(madeLine(page, id)).toBeVisible({ timeout: 60_000 });
  await settled(page);

  // An answer in the person's own words, from the chat's card and from the decision's page.
  const written = async (question: string, words: string, open: (id: string) => Promise<void>) => {
    await openChat(page);
    await say(page, `Ask it [[scenario: escalate ${question}|30]]`);
    const asked = await decisionTitled(stack, cookies, question);
    await settled(page);
    await open(asked.id);
    await page.locator('button[name="write-answer"]').click();
    await expect(page.locator('textarea[name="own-answer"]')).toBeFocused();
    await expect(page.locator('button[name="send-answer"]')).toBeDisabled();
    await page.locator('textarea[name="own-answer"]').fill(words);
    await page.locator('button[name="send-answer"]').click();
    await expect
      .poll(async () => (await decisionNow(stack, cookies, asked.id)).delivered, {
        timeout: 120_000,
      })
      .toBe(true);
    expect((await decisionNow(stack, cookies, asked.id)).choice).toBe("own");
    await openDecision(page, asked.id);
    await expect(page.locator("#decision-outcome")).toContainText(words);
    await openChat(page);
    await expect(madeLine(page, asked.id)).toContainText(words, { timeout: 60_000 });
    await expect(log(page).locator("article").last()).toContainText("in their own words", {
      timeout: 120_000,
    });
    await settled(page);
  };
  await written(`Paint the office ${tag}?`, "Only the front room", async (asked) => {
    await expect(escalation(page, asked)).toBeVisible();
  });
  await written(`Move the desks ${tag}?`, "After the holidays", (asked) =>
    openDecision(page, asked),
  );

  const missing = `No default ${tag}?`;
  await say(page, `Ask it [[scenario: escalate-incomplete ${missing}|30]]`);
  // An action brings its own default, so the schema leaves it out and the server asks for it here.
  const refusal = log(page).locator("article").last();
  await expect(refusal).toContainText("silence_default: must be one of the options");
  const found = await rpc(stack, "company/decisions", { query: missing, limit: 10 }, cookies);
  expect(isRecord(found) && Array.isArray(found.decisions) ? found.decisions : null).toEqual([]);
});

/** The app's service worker on the stack's web origin. */
async function appWorker(page: Page): Promise<Worker> {
  const origin = new URL(page.url()).origin;
  const running = page
    .context()
    .serviceWorkers()
    .find((worker) => worker.url().startsWith(origin));
  return running ?? page.context().waitForEvent("serviceworker", { timeout: 30_000 });
}

/** What a shown note carries, as the worker reads it back. */
interface ShownNote {
  title: string;
  body: string;
  tag: string;
  requireInteraction: boolean;
  actions: { action: string; title: string }[];
  data: unknown;
}

test("a notification button answers the escalation without opening the app", async ({
  page,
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

    // The person is elsewhere in the app; the Bot escalates in its own chat.
    const title = `Answer from the note ${tag}?`;
    const before = service.received.length;
    await rpc(
      stack,
      "bots/send",
      { botId: testBotId, text: `[[scenario: escalate ${title}|30]]` },
      cookies,
    );
    const { id } = await decisionTitled(stack, cookies, title);
    let payload: Record<string, unknown> = {};
    await expect
      .poll(
        () => {
          for (const push of service.received.slice(before)) {
            const opened = keys.open(push.body);
            if (isRecord(opened) && opened.decision === id) {
              payload = opened;
              return push.headers.ttl;
            }
          }
          return null;
        },
        { timeout: 120_000, message: "the escalation's push arrives" },
      )
      .toBe("86400");
    expect(payload).toMatchObject({
      decision: id,
      href: `/company/decisions/${id}`,
      tag: `novogent-decision-${id}`,
      actions: [
        { action: "1", title: "Renew for a year" },
        { action: "2", title: "Move to a cheaper host" },
      ],
    });
    expect(String(payload.title)).toContain(`Judge ${tag}`);

    // The worker shows it with its buttons, and the second button answers it in the worker.
    const pagesBefore = page.context().pages().length;
    const worker = await appWorker(page);
    const shown = await worker.evaluate(async (note): Promise<ShownNote[]> => {
      type Waiting = Event & { waitUntil(done: Promise<unknown>): void };
      interface Note {
        title: string;
        body: string;
        tag: string;
        requireInteraction: boolean;
        actions: readonly { action: string; title: string }[];
        data: unknown;
      }
      const scope = globalThis as unknown as {
        PushEvent: new (type: string, init: { data: string }) => Waiting;
        registration: { getNotifications(filter: { tag: string }): Promise<Note[]> };
        dispatchEvent(event: Event): boolean;
      };
      const waits: Promise<unknown>[] = [];
      const event = new scope.PushEvent("push", { data: JSON.stringify(note) });
      // A test's event is not the browser's, so the worker's waitUntil is collected here.
      Object.defineProperty(event, "waitUntil", {
        value: (done: Promise<unknown>) => waits.push(done),
      });
      scope.dispatchEvent(event);
      await Promise.all(waits);
      const notes = await scope.registration.getNotifications({ tag: String(note.tag) });
      return notes.map((each) => ({
        title: each.title,
        body: each.body,
        tag: each.tag,
        requireInteraction: each.requireInteraction,
        actions: each.actions.map(({ action, title }) => ({ action, title })),
        data: each.data,
      }));
    }, payload);
    expect(shown).toEqual([
      expect.objectContaining({
        tag: `novogent-decision-${id}`,
        requireInteraction: true,
        actions: [
          { action: "1", title: "Renew for a year" },
          { action: "2", title: "Move to a cheaper host" },
        ],
      }),
    ]);
    const answered = await worker.evaluate(async (tagged) => {
      type Waiting = Event & { waitUntil(done: Promise<unknown>): void };
      const scope = globalThis as unknown as {
        NotificationEvent: new (
          type: string,
          init: { notification: unknown; action: string },
        ) => Waiting;
        registration: { getNotifications(filter: { tag: string }): Promise<unknown[]> };
        dispatchEvent(event: Event): boolean;
      };
      const [note] = await scope.registration.getNotifications({ tag: tagged });
      const waits: Promise<unknown>[] = [];
      const event = new scope.NotificationEvent("notificationclick", {
        notification: note,
        action: "2",
      });
      Object.defineProperty(event, "waitUntil", {
        value: (done: Promise<unknown>) => waits.push(done),
      });
      scope.dispatchEvent(event);
      await Promise.all(waits);
      return (await scope.registration.getNotifications({ tag: tagged })).length;
    }, `novogent-decision-${id}`);
    expect(answered, "the pressed note closes").toBe(0);
    const after = await decisionNow(stack, cookies, id);
    expect([after.status, after.choice]).toEqual(["settled", "2"]);
    expect(page.context().pages().length, "the button opened no window").toBe(pagesBefore);
    await expect
      .poll(async () => (await decisionNow(stack, cookies, id)).delivered, { timeout: 120_000 })
      .toBe(true);

    const device = page.locator('#notifications-device [role="switch"]');
    await device.click();
    await expect(device).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
  } finally {
    await forgetDevices(stack, cookies);
    await service.close();
  }
  unreached(
    info,
    "vendor-push",
    "a vendor push service delivering the note and the operating system showing its buttons; the test dispatches the server's decrypted push and the button press inside the app's real service worker",
  );
});

test("a decision that spends money shows its sum in its currency on its row and its plate", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const title = `Advertise ${tag}?`;
  const scenario = `${title}|30||Both;Neither|Two channels.|The season passes.|4500 TRY 2 weeks`;
  await rpc(
    stack,
    "bots/send",
    { botId: testBotId, text: `[[scenario: escalate ${scenario}]]` },
    cookies,
  );
  const { id } = await decisionTitled(stack, cookies, title);
  // This file runs in the browser's English; the sum is written as the page writes it there.
  const sum = new Intl.NumberFormat("en", { style: "currency", currency: "TRY" }).format(4500);
  const whole = sum.replace(/[.,]00(?=\D*$)/, "");
  await page.goto("/company/decisions");
  await expect(page.locator(`#decision-${id} [data-amount]`)).toHaveText(whole, {
    timeout: 60_000,
  });
  await openDecision(page, id);
  // The plate's sum is a paragraph with what it covers; the list's rows keep their own short sums.
  const plate = page.locator("p[data-amount]");
  await expect(plate).toContainText(whole);
  await expect(plate).toContainText("2 weeks");
});

test("an escalation nobody answers takes its silence default at its deadline and tells the Bot", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  // Two deadlines of a minute pass, and each is applied by a sweep.
  test.setTimeout(600_000);
  const { cookies } = await owner.session();
  const title = `Wait it out ${tag}?`;
  await rpc(
    stack,
    "bots/send",
    { botId: testBotId, text: `[[scenario: escalate ${title}|1]]` },
    cookies,
  );
  const { id } = await decisionTitled(stack, cookies, title);
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).status, {
      timeout: 150_000,
      message: "the deadline passes and the silence default applies",
    })
    .toBe("settled");
  const after = await decisionNow(stack, cookies, id);
  expect([after.choice, after.settledBy?.kind]).toEqual(["2", "system"]);
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).delivered, { timeout: 120_000 })
    .toBe(true);
  await openDecision(page, id);
  await expect(page.locator("#decision-outcome")).toContainText("Move to a cheaper host");
  await capture("decision-silence", (each) => openDecision(each, id));
  await openChat(page);
  await expect(madeLine(page, id)).toBeVisible({ timeout: 60_000 });
  // One that spends takes no default: past its deadline it still waits, and says so.
  const paid = `Pay for it ${tag}?`;
  await rpc(
    stack,
    "bots/send",
    { botId: testBotId, text: `[[scenario: escalate ${paid}|1|||||4500 TRY]]` },
    cookies,
  );
  const open = await decisionTitled(stack, cookies, paid);
  await openDecision(page, open.id);
  const line = page.locator('[data-note="deadline"]');
  await expect(line).toContainText("the question stays open");
  await expect
    .poll(
      async () => {
        await openDecision(page, open.id);
        return line.textContent();
      },
      { timeout: 150_000, message: "the deadline passes and nothing is chosen" },
    )
    .toContain("Nothing was chosen");
  expect((await decisionNow(stack, cookies, open.id)).status).toBe("pending");
  await capture("decision-still-open", (each) => openDecision(each, open.id));
  unreached(
    info,
    "silence-after-restart",
    "the smoke stack cannot restart its server mid-run; packages/api/src/company/decisions.test.ts applies a passed deadline and redelivers after a restart on a real database",
  );
});

test("an escalation closes when its card is archived, without a turn for the Bot", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const title = `Still needed ${tag}?`;
  const card = makeCard(`Closed work ${tag}`);
  await rpc(
    stack,
    "bots/send",
    { botId: testBotId, text: `[[scenario: escalate ${title}|30|${card}]]` },
    cookies,
  );
  const { id } = await decisionTitled(stack, cookies, title);
  await expect.poll(() => cardNow(card).status, { timeout: 60_000 }).toBe("scheduled");
  execFileSync("hermes", ["kanban", "archive", card], {
    env: hermesEnv,
    stdio: "ignore",
    timeout: 60_000,
  });
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).status, {
      timeout: 100_000,
      message: "the next sweep finds the card archived",
    })
    .toBe("settled");
  const after = await decisionNow(stack, cookies, id);
  expect([after.choice, after.settledBy?.kind]).toEqual([null, "system"]);
  await openDecision(page, id);
  await expect(page.locator("#decision-outcome")).toBeVisible();
  await expect(page.locator("#decision-delivery")).toHaveCount(0);
  await capture("decision-closed", (each) => openDecision(each, id));
  await openChat(page);
  await expect(madeLine(page, id)).toHaveCount(0);
});

test("a review waits in the chat with each option to approve, change or skip, and the verdicts reach the Bot", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const title = `Subject lines ${tag}`;
  await openChat(page);
  await say(page, `Pick the lines [[scenario: review ${title}]]`);
  const { id } = await decisionTitled(stack, cookies, title);
  const review = (each: Page) =>
    each.locator(`section[data-event="review"][data-decision="${id}"]`);
  const item = (n: string) => review(page).locator(`[data-review-item="${n}"]`);
  const send = review(page).locator("[data-review-send]");
  await expect(review(page)).toHaveAttribute("data-state", "waiting", { timeout: 30_000 });
  await expect(review(page).locator("[data-review-item]")).toHaveCount(3);
  // The pencil opens a verdict on each option; approve all and reject answer in one press.
  await review(page).locator("[data-review-edit]").click();
  await expect(send, "nothing goes until every option has a verdict").toBeDisabled();
  await capture("chat-review", async (each) => {
    await openChat(each);
    await expect(review(each)).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
  });

  // The first approved from the keyboard, the second changed with a note, the third skipped.
  await item("1").locator('[data-verdict="approve"]').focus();
  await page.keyboard.press("Enter");
  await expect(item("1").locator('[data-verdict="approve"]')).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await item("2").locator('[data-verdict="change"]').click();
  await item("3").locator('[data-verdict="skip"]').click();
  await expect(send, "a change says what to change").toBeDisabled();
  await item("2").locator('textarea[name="review-note"]').fill("Say a minute, not a week");
  await expect(send).toBeEnabled();
  await send.click();
  await expect(review(page)).toHaveAttribute("data-state", "answered", { timeout: 30_000 });
  await expect(item("2").locator('[data-said="change"]')).toBeVisible();
  await expect(item("2")).toContainText("Say a minute, not a week");
  await expect
    .poll(async () => (await decisionNow(stack, cookies, id)).delivered, {
      timeout: 120_000,
      message: "the verdicts reach the Bot",
    })
    .toBe(true);
  await expect(madeLine(page, id)).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator("article").last()).toContainText(`reviewed "${title}"`, {
    timeout: 120_000,
  });

  // Its page says who reviewed it, each verdict, and that the Bot has them.
  await page.goto(`/company/decisions/${id}`);
  await expect(review(page)).toHaveAttribute("data-state", "answered", { timeout: 60_000 });
  await expect(page.locator("#decision-delivery")).toBeVisible();
  await capture("decision-reviewed", async (each) => {
    await each.goto(`/company/decisions/${id}`);
    await expect(review(each)).toHaveAttribute("data-state", "answered", { timeout: 60_000 });
  });
});
