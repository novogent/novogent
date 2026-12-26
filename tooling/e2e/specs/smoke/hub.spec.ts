import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc, type StateCookie } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// The Hub (ADR-024) on the development Hermes with the fake model: Company opens on what waits for
// the person, what is happening now and how the goals are going. A spec Bot escalates, asks a
// question and blocks a card on the person through the fake model; each is answered where the Hub
// opens it and leaves the list without a reload. A Bot at work shows under Now, a goal under
// Going, and a company without goals is led to its first. Cards are made unassigned on the
// development board, so no worker takes them. Elements are found by id, name, value and data
// attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `steward-${tag}`;
let testBotId: string;
const hermesEnv = {
  ...process.env,
  HERMES_HOME: devHermesHome,
  HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
};
const cards: string[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function hermesJson(args: string[]): unknown {
  return JSON.parse(
    execFileSync("hermes", args, { env: hermesEnv, encoding: "utf8", timeout: 60_000 }),
  );
}

/** An unassigned card on the development board, for the Bot to block on the person. */
function makeCard(title: string, after?: string): string {
  const parent = after ? ["--parent", after] : [];
  const made = hermesJson([
    "kanban",
    "create",
    title,
    "--created-by",
    "novogent-e2e",
    "--json",
    ...parent,
  ]);
  if (!isRecord(made) || typeof made.id !== "string") throw new Error("No card id from Hermes.");
  cards.push(made.id);
  return made.id;
}

function cardNow(id: string): { status: string; comments: { author: string; body: string }[] } {
  const shown = hermesJson(["kanban", "show", id, "--json"]);
  if (!isRecord(shown) || !isRecord(shown.task)) throw new Error(`Hermes shows no card ${id}.`);
  const comments = Array.isArray(shown.comments) ? shown.comments : [];
  return {
    status: String(shown.task.status),
    comments: comments.map((each) =>
      isRecord(each)
        ? { author: String(each.author), body: String(each.body) }
        : { author: "", body: "" },
    ),
  };
}

async function pendingTitled(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  title: string,
): Promise<string> {
  let id = "";
  await expect
    .poll(
      async () => {
        const page = await rpc(stack, "company/waiting", undefined, cookies);
        const list = isRecord(page) && Array.isArray(page.decisions) ? page.decisions : [];
        const found = list.find((each) => isRecord(each) && each.title === title);
        id = isRecord(found) && typeof found.id === "string" ? found.id : "";
        return id;
      },
      { timeout: 120_000, message: `the escalation "${title}" waits` },
    )
    .not.toBe("");
  return id;
}

/** A message to the Bot; one sent while a turn runs waits for it rather than redirecting it. */
const send = (stack: StackUrls, cookies: readonly StateCookie[], text: string) =>
  rpc(stack, "bots/send", { botId: testBotId, text, how: "queue" }, cookies);

const waiting = (page: Page) => page.locator("section#hub-waiting");
const toast = (page: Page) => page.locator("[data-sonner-toast]");

async function openHub(page: Page): Promise<void> {
  await page.goto("/company");
  await expect(page.locator("section#hub-going")).toBeVisible({ timeout: 60_000 });
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Steward ${tag}`, hue: 290, role: "", soul: "" },
    cookies,
  );
  // Hermes serves the Kanban tools in a Bot's own chat only with its kanban toolset on.
  await rpc(
    stack,
    "abilities/setTool",
    { botId: testBotId, name: "kanban", on: true },
    cookies,
    120_000,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "bots/stop", { botId: testBotId }, cookies).catch(() => undefined);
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

test("a company without goals is led from the Hub to its first goal", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const goals = await rpc(stack, "goals/state", undefined, cookies);
  if (isRecord(goals) && Array.isArray(goals.goals) && goals.goals.length > 0) {
    unreached(info, "hub-empty", "an earlier spec of this run already set a goal");
    return;
  }
  // On a phone Company opens from the tab bar, and from 900 px from the rail.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator('#tab-bar a[href="/company"]').click();
  await expect(page.locator("section#hub-going")).toBeVisible({ timeout: 60_000 });
  if (wide) await page.setViewportSize(wide);
  await page.goto("/");
  await page.locator('[data-rail] [data-menu="rail-more"]').click();
  await page.locator('[data-rail-more="/company"]').click();
  await expect(page.locator("#hub-going-empty")).toBeVisible({ timeout: 60_000 });
  // From 900 px what waits lives on For you in the rail, so the Hub leads with the month.
  await expect(waiting(page)).toHaveCount(0);
  await expect(page.locator("a#company-spend")).toBeVisible();
  await expect(page.locator("section#hub-now")).toHaveAttribute("aria-busy", "false", {
    timeout: 60_000,
  });
  await expect(page.locator('section#hub-now [data-tally="working"]')).toBeVisible();
  if ((await page.locator("section#hub-now [data-bot]").count()) === 0)
    await expect(page.locator("#hub-now-empty")).toBeVisible();
  else
    unreached(
      info,
      "hub-now-empty",
      "the development Hermes shared with this run has a Bot at work",
    );
  await capture("hub-empty", async (each) => {
    await openHub(each);
    await expect(each.locator("#hub-going-empty")).toBeVisible({ timeout: 60_000 });
  });

  await page.locator("a#hub-first-goal").click();
  await expect(page).toHaveURL(/\/company\/goals/);
  // The sheet takes focus itself, so a phone does not raise its keyboard over the explanation.
  await expect(page.locator("dialog[open]")).toBeFocused({ timeout: 30_000 });
  await expect(page.locator('dialog[open] input[name="title"]')).toBeVisible();
  await expect(page, "the sheet clears the link's request").not.toHaveURL(/add=/);
});

test("what waits is answered in place in a phone's Hub, and a card a Bot blocked on For you; a Bot's answered question closes with Undo", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const title = `Approve the print run ${tag}?`;
  const card = makeCard(`Cover for the catalogue ${tag}`);
  const need = `Which cover should the catalogue have ${tag}?`;
  // Three tasks follow it, one after another, so none of them starts before the answer.
  const later = ["Print it", "Pack it", "Send it"].reduce<string[]>(
    (all, name) => [...all, makeCard(`${name} ${tag}`, all.at(-1) ?? card)],
    [],
  );

  // The Bot escalates, then blocks the card on the person.
  await send(stack, cookies, `[[scenario: escalate ${title}|30]]`);
  const decision = await pendingTitled(stack, cookies, title);
  await send(stack, cookies, `[[scenario: block ${card}|${need}]]`);
  await expect.poll(() => cardNow(card).status, { timeout: 120_000 }).toBe("blocked");

  // From 900 px the blocked card waits on For you beside the rest, and is answered there by
  // keyboard: a comment in the person's name, then ready.
  const row = page
    .locator("#for-you [data-waits]")
    .filter({ hasText: `Cover for the catalogue ${tag}` });
  await page.goto("/waiting");
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.locator("a").click();
  const opened = page.locator(`#for-you-card-${card}`);
  await expect(opened).toContainText(need, { timeout: 60_000 });
  await capture("for-you-card", async (each) => {
    await each.goto(`/waiting?open=card:${card}`);
    await expect(each.locator(`#for-you-card-${card}`)).toContainText(need, { timeout: 60_000 });
  });
  const laterWork = opened.locator('[data-later-work="3"]');
  await laterWork.locator("summary").click();
  await expect(laterWork.locator("a")).toHaveCount(later.length);
  // Later puts it off for this person alone: it folds under the list and comes back when they say so.
  const under = page.locator(`[data-later-for="card:${card}"]`);
  await under.locator('[data-action="postpone"]').click();
  await page.locator('[role="menuitem"][data-choice="tomorrow"]').click();
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("[data-put-off]")).toBeVisible();
  await under.locator('[data-action="bring-back"]').click();
  await expect(row).toBeVisible({ timeout: 30_000 });
  // Remove takes it off this person's list with no time to come back, until they say so.
  await under.locator('[data-action="remove-item"]').click();
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator('[data-put-off] [data-removed="true"]')).toHaveCount(1);
  await under.locator('[data-action="bring-back"]').click();
  await expect(row).toBeVisible({ timeout: 30_000 });
  // A picture goes with the words, and the answer names its path in the working folder.
  const answer = `The blue one ${tag}`;
  await opened.locator('textarea[name="card-answer"]').fill(answer);
  await opened.locator('input[type="file"]').setInputFiles({
    name: `cover-${tag}.png`,
    mimeType: "image/png",
    buffer: Buffer.from("cover"),
  });
  await expect(opened.locator('[data-answer-file="given"]')).toBeVisible({ timeout: 60_000 });
  await opened.locator('button[data-action="answer-card"]').focus();
  await page.keyboard.press("Enter");
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  await expect(row).toHaveCount(0, { timeout: 30_000 });
  const after = cardNow(card);
  expect(after.status, "the answer sends the card back").toBe("ready");
  const said = after.comments.find((each) => each.body.startsWith(answer));
  expect(said?.body).toMatch(
    /\n\nAttached file in the working folder: attachments\/cover-[\da-f]+\.png$/,
  );
  expect(said?.author).not.toBe("novogent");

  // A card blocked with two questions shows the same form a chat has, answered with one Send. Words begun to a question that somebody else settled meanwhile stay, to copy or to send.
  const asks = [
    "Two things are open.",
    "1. Which cover?",
    "- Blue (recommended)",
    "- Green",
    "2. When?",
    "- Today",
    "- Monday",
  ].join("\n");
  const waits = (name: string) => page.locator("#for-you [data-waits]").filter({ hasText: name });
  const choices = makeCard(`Choices for the catalogue ${tag}`);
  await send(stack, cookies, `[[scenario: block ${choices}|${asks}]]`);
  await expect.poll(() => cardNow(choices).status, { timeout: 120_000 }).toBe("blocked");
  const choicesRow = waits(`Choices for the catalogue ${tag}`);
  await expect(choicesRow).toBeVisible({ timeout: 60_000 });
  await choicesRow.locator("a").click();
  const form = page.locator(`#for-you-card-${choices} [data-card-questions="2"]`);
  await expect(form.locator('[role="radio"]')).toHaveCount(4, { timeout: 60_000 });
  await capture("for-you-card-questions", async (each) => {
    await each.goto(`/waiting?open=card:${choices}`);
    await expect(each.locator("[data-card-questions]")).toBeVisible({ timeout: 60_000 });
  });
  await form.locator('[role="radio"]').nth(1).click();
  await form.locator('[role="radio"]').nth(2).click();
  await form.locator('button[type="submit"]').click();
  await expect(choicesRow).toHaveCount(0, { timeout: 30_000 });
  expect(cardNow(choices).comments.map((each) => each.body)).toContain(
    "1. Which cover?\nGreen\n\n2. When?\nToday",
  );

  const settled = makeCard(`Paper for the catalogue ${tag}`);
  await send(stack, cookies, `[[scenario: block ${settled}|Which paper?]]`);
  const settledRow = waits(`Paper for the catalogue ${tag}`);
  await expect(settledRow).toBeVisible({ timeout: 120_000 });
  await settledRow.locator("a").click();
  const late = `Too late ${tag}`;
  await page.locator(`#for-you-card-${settled} textarea[name="card-answer"]`).fill(late);
  await rpc(stack, "hub/answerCard", { id: settled, text: "Settled elsewhere." }, cookies);
  const kept = page.locator("[data-kept-answer]").filter({ hasText: late });
  await expect(kept).toBeVisible({ timeout: 60_000 });
  await kept.locator('[data-action="let-go"]').click();
  await expect(kept).toHaveCount(0);

  // Now the Bot asks in its chat; a message sent to it after this would close the question.
  await send(stack, cookies, "[[scenario: question]]");

  // On a phone the Hub answers the rest in place.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await openHub(page);
  const escalation = waiting(page).locator(
    `[data-event="escalation"][data-decision="${decision}"]`,
  );
  const ask = waiting(page).locator(`[data-waiting="${testBotId}"] section[data-ask="question"]`);
  await expect(escalation).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
  await expect(ask).toBeVisible({ timeout: 60_000 });
  await capture("hub-waiting", async (each) => {
    await each.setViewportSize({ width: 390, height: 844 });
    await openHub(each);
    await expect(
      waiting(each).locator(`[data-event="escalation"][data-decision="${decision}"]`),
    ).toBeVisible({ timeout: 60_000 });
  });

  // The escalation is answered in place and leaves the list.
  await escalation.locator('button[name="answer"][value="1"]').click();
  await expect(toast(page).last()).toBeVisible({ timeout: 30_000 });
  await expect(escalation).toHaveCount(0, { timeout: 30_000 });

  // The Bot's question is answered in place: one choice sends it, and the card closes where it
  // stood with Undo, which tells the Bot to ask again; the chat shows that as an event.
  await ask.getByRole("radio").first().click();
  const closed = waiting(page).locator("[data-answered]");
  await expect(closed).toBeVisible({ timeout: 30_000 });
  await expect(ask).toHaveCount(0);
  const undo = closed.locator('button[data-action="take-back"]');
  await expect(undo).toBeVisible({ timeout: 30_000 });
  await undo.focus();
  await page.keyboard.press("Enter");
  await expect(undo).toHaveCount(0, { timeout: 60_000 });
  await page.goto(`/bots/${testBotId}`);
  await expect(page.getByRole("log").locator('[data-wake="answer"]')).toBeVisible({
    timeout: 60_000,
  });
  await openHub(page);
  await expect(page.locator(`[data-waiting="${testBotId}"]`)).toHaveCount(0, { timeout: 30_000 });
  if (wide) await page.setViewportSize(wide);
});

test("a Bot at work shows under Now, and a goal under Going with its week and target", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const goalTitle = `Catalogue orders ${tag}`;
  const saved = await rpc(
    stack,
    "goals/save",
    { title: goalTitle, target: 250, unit: "orders", sourceFile: null },
    cookies,
  );
  const goal = isRecord(saved) && typeof saved.id === "string" ? saved.id : "";

  await openHub(page);
  const going = page.locator(`section#hub-going a[data-goal="${goal}"]`);
  await expect(going).toContainText(goalTitle, { timeout: 60_000 });
  await expect(going).toContainText("250");

  // A turn held at work: the Bot shows under Now while it runs, and leaves when it stops.
  await send(stack, cookies, "Plan the launch [[scenario: plan hold]]");
  const now = page.locator(`section#hub-now [data-bot="${testBotId}"]`);
  await expect(now).toBeVisible({ timeout: 60_000 });
  await capture("hub", async (each) => {
    await openHub(each);
    await expect(each.locator(`section#hub-now [data-bot="${testBotId}"]`)).toBeVisible({
      timeout: 60_000,
    });
  });
  await now.locator("a").first().click();
  await expect(page).toHaveURL(new RegExp(`/bots/${testBotId}$`));
  await rpc(stack, "bots/stop", { botId: testBotId }, cookies);
  await openHub(page);
  await expect(page.locator(`section#hub-now [data-bot="${testBotId}"]`)).toHaveCount(0, {
    timeout: 60_000,
  });
  await going.click();
  await expect(page).toHaveURL(/\/company\/goals/);
  await expect(page.locator(`#goal-${goal}`)).toBeVisible({ timeout: 60_000 });
  await rpc(stack, "goals/archive", { id: goal }, cookies);
});
