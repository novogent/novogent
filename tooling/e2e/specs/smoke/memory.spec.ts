import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { repository } from "../../src/paths.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The company's memory (ADR-026) on the development Honcho that `pnpm dev:honcho` runs: turned on
// from Settings, a company fact added, found, forgotten and brought back from its history, recalled
// by a Bot's turn through Novogent's memory provider, and the Bot memory page showing what the Bot
// learned; a team of the chart with its own memory page and the setting for which teams learn.
// Turning memory on makes the memory Bot on the development Hermes; the run turns memory
// off and deletes that Bot before it ends, so the development Hermes keeps only ada and bora on
// their built-in memory.

test.describe.configure({ mode: "serial", timeout: 600_000 });

const ACT = { timeout: 30_000 };
const tag = randomBytes(3).toString("hex");
// The development Honcho's embeddings are hashes, so a search or a recall finds only the same
// words: the fact carries the fake model's recall marker, and the turn that recalls it is the fact.
const FACT = `Invoices for ${tag} go out on Fridays. [[scenario: recall ${tag}]]`;

/** The development Honcho's address and admin key, never printed; null when it was never started. */
function devHoncho(): { url: string; key: string } | null {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(
        process.env.NOVOGENT_SMOKE_HONCHO_FILE ?? join(repository, ".dev/honcho/connection.json"),
        "utf8",
      ),
    );
    if (typeof parsed !== "object" || parsed === null) return null;
    const { url, key } = parsed as Record<string, unknown>;
    return typeof url === "string" &&
      /^http:\/\/127\.0\.0\.1:\d+$/.test(url) &&
      typeof key === "string"
      ? { url, key }
      : null;
  } catch {
    return null;
  }
}

const turnOnForm = (page: Page) => page.locator("#memory-turn-on");
const company = (page: Page) => page.locator('[data-learned="company"]');
const facts = (page: Page) => company(page).locator("li", { has: page.locator("[data-fact]") });

/**
 * Opens "Use a Honcho you already run", which starts closed where Novogent can set Honcho up on its
 * own computer, and waits for the form that turns memory on with such a Honcho.
 */
async function showTurnOn(page: Page): Promise<void> {
  const own = page.locator("#memory-own-honcho");
  await expect(own).toBeVisible({ timeout: 60_000 });
  // It opens by itself once the page knows this computer, so a click just then closes it again.
  await expect(async () => {
    if (!(await own.evaluate((node) => (node as HTMLDetailsElement).open)))
      await own.locator("summary").click(ACT);
    await expect(turnOnForm(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

async function fillTurnOn(
  page: Page,
  url: string,
  company: { workspace: string; key: string },
  priv: { workspace: string; key: string },
): Promise<void> {
  const fields = turnOnForm(page).locator("input");
  await fields.nth(0).fill(url, ACT);
  await fields.nth(1).fill(company.workspace, ACT);
  await fields.nth(2).fill(company.key, ACT);
  await fields.nth(3).fill(priv.workspace, ACT);
  await fields.nth(4).fill(priv.key, ACT);
  await fields.nth(4).press("Enter");
}

/** A token that names `workspace` with no admin claim; the dev Honcho still checks its signature. */
function workspaceToken(workspace: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part({ t: "", w: workspace })}.not-a-signature`;
}

/** A workspace and its scoped key, made with the development Honcho's admin key. */
async function devWorkspace(
  honcho: { url: string; key: string },
  workspace: string,
): Promise<{ workspace: string; key: string }> {
  const created = await fetch(`${honcho.url}/v3/workspaces`, {
    method: "POST",
    headers: { authorization: `Bearer ${honcho.key}`, "content-type": "application/json" },
    body: JSON.stringify({ id: workspace }),
  });
  expect(created.ok, `workspace ${workspace} was made`).toBe(true);
  const keyed = await fetch(`${honcho.url}/v3/keys?workspace_id=${encodeURIComponent(workspace)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${honcho.key}` },
  });
  expect(keyed.ok, `workspace ${workspace} got a key`).toBe(true);
  const body = (await keyed.json()) as { key: string };
  return { workspace, key: body.key };
}

/** Two workspaces and their scoped keys for one installation. */
async function devSpaces(
  honcho: { url: string; key: string },
  suffix: string,
): Promise<{
  company: { workspace: string; key: string };
  private: { workspace: string; key: string };
}> {
  const [company, priv] = await Promise.all([
    devWorkspace(honcho, `smoke-${suffix}-company`),
    devWorkspace(honcho, `smoke-${suffix}-private`),
  ]);
  return { company, private: priv };
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const status = (await rpc(stack, "memory/service", undefined, cookies).catch(() => null)) as {
    memoryBot?: string | null;
  } | null;
  await rpc(stack, "memory/disconnect", undefined, cookies, 300_000).catch(() => undefined);
  if (status?.memoryBot)
    await rpc(stack, "botAdmin/delete", { botId: status.memoryBot }, cookies, 300_000).catch(
      () => undefined,
    );
});

test("memory starts off, and an address where no Honcho answers is refused", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  await page.goto("/settings/memory");
  await expect(page.locator("#memory-own-honcho")).toBeVisible({ timeout: 60_000 });
  await capture("memory-off", async (each) => {
    await each.goto("/settings/memory");
    await expect(each.locator("#memory-own-honcho")).toBeVisible({ timeout: 60_000 });
  });

  // Setting memory up on this computer waits for both of memory's models.
  const { cookies } = await owner.session();
  const host = (await rpc(stack, "memory/host", undefined, cookies)) as { blocked: string | null };
  if (host.blocked === null) await expect(page.locator("#memory-set-up")).toBeDisabled();
  else await expect(page.locator("#memory-set-up")).toHaveCount(0);

  await showTurnOn(page);

  // Port 9 (discard) has no Honcho on it.
  const unreachableCompany = { workspace: "smoke-company", key: workspaceToken("smoke-company") };
  const unreachablePrivate = { workspace: "smoke-private", key: workspaceToken("smoke-private") };
  await fillTurnOn(page, "http://127.0.0.1:9", unreachableCompany, unreachablePrivate);
  const alert = turnOnForm(page).locator('[role="alert"]');
  await expect(alert).toBeVisible({ timeout: 60_000 });
  await expect(turnOnForm(page).locator('input[aria-invalid="true"]')).toHaveCount(1);
  const unreachable = await alert.innerText();

  // The model address on the same page is Novogent's, the one Honcho is given, and is named so.
  const own = /http\S+/.exec(await page.locator("#memory-model-address").innerText())?.[0] ?? "";
  expect(own, "the page shows the model address").toContain("/memory-model/v1");
  await fillTurnOn(page, own, unreachableCompany, unreachablePrivate);
  await expect(alert).toBeVisible({ timeout: 60_000 });
  await expect(alert, "Novogent's own address is refused as such").not.toHaveText(unreachable);
});

test("memory's models are picked in Settings, and Honcho's calls run on them through Hermes", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  await page.goto("/settings/memory");
  await showTurnOn(page);
  await expect(page.locator("#memory-model-address")).toContainText("/memory-model/v1", {
    timeout: 60_000,
  });
  await expect(page.locator("#memory-model-key")).toBeVisible();
  await capture("memory-models", async (each) => {
    await each.goto("/settings/memory");
    await showTurnOn(each);
  });

  const { cookies } = await owner.session();
  const { key } = (await rpc(stack, "memory/model", undefined, cookies)) as { key: string };
  // Honcho's own OpenAI client, as its deriver and its dialectic call the route.
  const ask = (stream: boolean) =>
    fetch(`${stack.server}/memory-model/v1/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-5.4-mini",
        messages: [{ role: "user", content: "Say hello." }],
        stream,
        ...(stream ? { stream_options: { include_usage: true } } : {}),
      }),
    });
  expect((await ask(false)).status, "no thinking model is picked yet").toBe(503);

  await page.locator("#memory-model-chat").click();
  await page.locator("dialog[open] [data-model-option]").first().click(ACT);
  await expect(page.locator("dialog[open]")).toHaveCount(0, { timeout: 60_000 });

  const answer = await ask(false);
  expect(answer.status, "the call ran on the picked model through Hermes").toBe(200);
  const body = (await answer.json()) as { choices: { message: { content: string | null } }[] };
  expect(body.choices[0]?.message.content).toBeTruthy();
  const streamed = await (await ask(true)).text();
  expect(streamed.endsWith("data: [DONE]\n\n"), "a streamed call ends as a stream does").toBe(true);
  const usage = (await rpc(stack, "budget/usage", { days: 7 }, cookies)) as {
    memory: { calls: number };
  };
  expect(usage.memory.calls, "both calls show as Memory on Usage").toBe(2);

  // The search model: the development service lists no embedding models, so its name is typed,
  // and the fake model, which makes none, is refused when it is tried instead of kept.
  await page.locator("#memory-model-embedding").click(ACT);
  const sheet = page.locator("dialog[open]");
  await sheet.getByRole("combobox").click(ACT);
  await page.getByRole("option", { name: /fake/i }).click(ACT);
  const typed = sheet.getByRole("textbox");
  await expect(typed).toBeVisible({ timeout: 60_000 });
  await typed.fill("novogent-fake-embedding", ACT);
  await sheet.locator('button[type="submit"]').click(ACT);
  await expect(sheet.getByRole("alert"), "a model that makes no embeddings is refused").toBeVisible(
    {
      timeout: 60_000,
    },
  );
  const picked = (await rpc(stack, "memory/model", undefined, cookies)) as { embedding: unknown };
  expect(picked.embedding, "the refused model is not kept").toBeNull();
});

test("memory turned on keeps a company fact that is found, forgotten, brought back and recalled", async ({
  page,
  capture,
  stack,
  owner,
}, info) => {
  const honcho = devHoncho();
  if (!honcho) {
    unreached(info, "memory-on", "no development Honcho: run `pnpm dev:honcho` once");
    test.skip();
    return;
  }

  await page.goto("/settings/memory");
  await showTurnOn(page);
  const spaces = await devSpaces(honcho, tag);
  await fillTurnOn(page, honcho.url, spaces.company, spaces.private);
  // Turning memory on makes the memory Bot and links the provider into every Bot.
  await expect(page.locator("#memory-status")).toBeVisible({ timeout: 300_000 });
  await capture("memory-on", async (each) => {
    await each.goto("/settings/memory");
    await expect(each.locator("#memory-status")).toBeVisible({ timeout: 60_000 });
  });

  await page.goto("/company/memory");
  await expect(company(page)).toBeVisible({ timeout: 60_000 });
  const add = company(page).locator("form").first().locator("input");
  await add.fill(FACT, ACT);
  await add.press("Enter");
  await expect(facts(page).filter({ hasText: FACT })).toHaveCount(1, { timeout: 60_000 });
  await capture("company-memory", async (each) => {
    await each.goto("/company/memory");
    await expect(company(each).locator("[data-fact]").first()).toBeVisible({ timeout: 60_000 });
  });

  const search = company(page).locator('input[type="search"]');
  await search.fill(FACT, ACT);
  await search.press("Enter");
  await expect(facts(page).filter({ hasText: FACT })).toHaveCount(1, { timeout: 60_000 });
  await search.fill("", ACT);

  // Forget it from the keyboard, then bring it back from the memory's history.
  const fact = facts(page).filter({ hasText: FACT });
  await fact.locator("[data-forget-fact]").focus();
  await page.keyboard.press("Enter");
  await expect(facts(page).filter({ hasText: FACT })).toHaveCount(0, { timeout: 60_000 });
  await company(page).locator("details > summary").click(ACT);
  const undo = company(page).locator('[data-action="undo-memory"]').first();
  await expect(undo).toBeVisible({ timeout: 60_000 });
  await undo.click(ACT);
  await expect(facts(page).filter({ hasText: FACT })).toHaveCount(1, { timeout: 60_000 });

  // A new conversation is built with memory on (an open Bot Chat switches over later), so its turn
  // recalls the fact through the provider, the server and Honcho.
  const { cookies } = await owner.session();
  const topic = (await rpc(stack, "topics/create", { botId: fixtures.ada }, cookies)) as {
    id: string;
  };
  try {
    await page.goto(`/bots/${fixtures.ada}?topic=${topic.id}`);
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    await page.locator("#composer").fill(FACT);
    await page.locator("#composer").press("Enter");
    await expect(
      page
        .getByRole("log")
        .locator("article")
        .filter({ hasText: new RegExp(`I remember: .*Invoices for ${tag}`) }),
      "the turn was given the company fact",
    ).toBeVisible({ timeout: 120_000 });

    // The reply says that it had it, also after a reload; correcting it there offers a new answer.
    await page.reload();
    await page.locator('[data-memory="used"]').last().click(ACT);
    const held = page.locator('[data-reply-fact="held"]').filter({ hasText: FACT });
    await expect(held).toBeVisible({ timeout: 60_000 });
    await held.locator('[data-action="correct-fact"]').click(ACT);
    const corrected = `Invoices for ${tag} go out on Mondays.`;
    await page.locator("[data-memory-facts] textarea").fill(corrected, ACT);
    await page.locator('[data-memory-facts] form button[type="submit"]').click(ACT);
    await expect(page.locator("[data-reply-fact]").filter({ hasText: corrected })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator('[data-action="answer-again"]')).toBeVisible({ timeout: 60_000 });
  } finally {
    await rpc(
      stack,
      "topics/archive",
      { botId: fixtures.ada, topic: topic.id, archived: true },
      cookies,
    );
  }

  await page.goto(`/bots/${fixtures.ada}/memory`);
  await expect(page.locator(`[data-learned="bot:${fixtures.ada}"]`)).toBeVisible({
    timeout: 60_000,
  });
});

test("a fact whose last day has passed moves to Ended, and Bring back returns it", async ({
  page,
  stack,
  owner,
}, info) => {
  if (!devHoncho()) {
    unreached(info, "ended-fact", "no development Honcho: run `pnpm dev:honcho` once");
    test.skip();
    return;
  }
  const { cookies } = await owner.session();
  const text = `The ${tag} office is closed for the holidays.`;
  await rpc(stack, "memory/saveFact", { memory: "company", text, until: "2020-01-05" }, cookies);
  await page.goto("/company/memory");
  const ended = company(page).locator("[data-ended]");
  await expect(ended).toBeVisible({ timeout: 60_000 });
  await expect(facts(page).filter({ hasText: text })).toHaveCount(0);
  await ended.locator("summary").click(ACT);
  const row = ended.locator("li").filter({ hasText: text });
  await row.locator('[data-action="bring-back"]').click(ACT);
  await expect(facts(page).filter({ hasText: text })).toHaveCount(1, { timeout: 60_000 });

  // The same fact takes a last day again from its editor.
  await facts(page).filter({ hasText: text }).locator("[data-fact]").click(ACT);
  await company(page).locator('[data-action="add-last-day"]').click(ACT);
  await company(page).locator('form button[type="submit"]').last().click(ACT);
  await expect(facts(page).filter({ hasText: text }).locator("[data-until]")).toBeVisible({
    timeout: 60_000,
  });
});

test("what a person saves in their chat stays theirs until they share a sentence, which an owner can undo", async ({
  page,
  browser,
  capture,
  stack,
  owner,
}, info) => {
  if (!devHoncho()) {
    unreached(info, "memory-per-person", "no development Honcho: run `pnpm dev:honcho` once");
    test.skip();
    return;
  }
  const { cookies } = await owner.session();
  const secret = `Marker ${tag} is looking for another job`;
  const botId = await createBot(
    stack,
    { profileName: `kept-${tag}`, name: `Kept ${tag}`, hue: 120, role: "", soul: "" },
    cookies,
  );
  const call = async (view: Page, tool: string, args: Record<string, unknown>, answer: RegExp) => {
    await view.goto(`/bots/${botId}`);
    await expect(view.locator("#composer")).toBeVisible({ timeout: 60_000 });
    const asked = `Do it ${randomBytes(4).toString("hex")}`;
    await view
      .locator("#composer")
      .fill(`${asked} [[scenario: call ${tool}|${JSON.stringify(args)}]]`);
    await view.locator("#composer").press("Enter");
    // Only an answer below this message is its answer; an earlier search reads the same.
    const said = view
      .getByRole("log")
      .locator('[data-role="user"]')
      .filter({ hasText: asked })
      .locator("xpath=following::article")
      .getByText(answer)
      .last();
    await expect(said).toBeVisible({ timeout: 120_000 });
    // The reply is written word by word; its JSON reads only once all of it is there.
    let whole = "";
    await expect(async () => {
      whole = await said.innerText();
      JSON.parse(whole.slice(whole.indexOf("{")));
    }).toPass({ timeout: 30_000 });
    return whole;
  };
  try {
    const name = `Apart ${tag}`;
    const rights = { message: true, share: false, assign: false, manage: false };
    const token = await createInvitationToken(stack, cookies, name, [{ botId, rights }]);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      storageState: { cookies: await signUp(stack, newCredentials(name), token), origins: [] },
    });
    try {
      const other = await context.newPage();
      const company = { memory: "company", fact: secret };
      await call(other, "memory_save", company, /The tool says: .*private to the person writing/);
      await call(other, "memory_save", { memory: "own", fact: secret }, /The tool says: .*"id"/);
      const query = { query: secret, memory: "own" };
      const theirs = await call(other, "memory_search", query, /The tool says: .*"facts"/);
      expect(theirs).toContain("looking for another job");
      const owners = await call(page, "memory_search", query, /The tool says: .*"facts"/);
      expect(owners, "an owner's turn is another person's too").not.toContain(
        "looking for another",
      );

      const answered = async (fact: string, button: string, outcome: string) => {
        await call(other, "memory_share", { memory: "company", fact }, /The tool says: .*"asked"/);
        const card = other.locator('[data-share="ask"]').last();
        await expect(card.locator("[data-share-text]")).toHaveText(fact, ACT);
        await card.locator(`button[name="${button}"]`).click(ACT);
        await expect(other.locator(`[data-share="${outcome}"]`).last()).toBeVisible(ACT);
      };
      const kept = `Marker ${tag} prefers the morning shift`;
      const shared = `Marker ${tag} parcels go to Dock 4`;
      await answered(kept, "only-me", "private");
      await answered(shared, "share", "shared");
      const inCompany = (query: string) =>
        call(page, "memory_search", { query, memory: "company" }, /The tool says: .*"facts"/);
      expect(await inCompany(shared), "another person's Bot uses it").toContain("Dock 4");
      expect(await inCompany(kept), "Only me shares nothing").not.toContain("morning shift");

      await capture("company-memory-recent", async (each) => {
        await each.goto("/company/memory");
        const recent = each.locator("[data-recently-learned]");
        await expect(recent.getByText(shared)).toBeVisible({ timeout: 60_000 });
        await expect(recent.getByText(name)).toBeVisible();
      });
      await capture("for-you-shares", async (each) => {
        await each.goto("/waiting");
        await expect(each.locator("#for-you-shares").getByText(shared).first()).toBeVisible({
          timeout: 60_000,
        });
      });
      const news = page.locator("#for-you-shares");
      await page.goto("/waiting");
      await expect(news).not.toContainText("morning shift", { timeout: 60_000 });
      await news
        .locator("[data-share-id]")
        .filter({ hasText: shared })
        .locator('[data-action="undo-share"]')
        .click(ACT);
      await expect(news).toHaveCount(0, { timeout: 60_000 });
      expect(await inCompany(shared), "an undo takes it from everybody").not.toContain("Dock 4");

      const own = `Marker ${tag} is closed on Mondays`;
      await call(
        page,
        "memory_share",
        { memory: "company", fact: own },
        /The tool says: .*"asked"/,
      );
      await capture("share-question", async (each) => {
        await each.goto(`/bots/${botId}`);
        await expect(each.locator('[data-share="ask"]').last()).toContainText(own, {
          timeout: 60_000,
        });
      });
    } finally {
      await context.close();
    }
    await page.goto(`/bots/${botId}/memory`);
    await expect(page.locator(`[data-learned="bot:${botId}"]`)).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("[data-fact]").filter({ hasText: secret })).toHaveCount(0);
  } finally {
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});

test("another computer's memory can be linked read-only and read on the company screen", async ({
  page,
}, info) => {
  const honcho = devHoncho();
  if (!honcho) {
    unreached(info, "linked-memory", "no development Honcho: run `pnpm dev:honcho` once");
    test.skip();
    return;
  }
  const linked = await devWorkspace(honcho, `smoke-${tag}-linked`);
  const factText = `The linked computer ships from ${tag}.`;
  const linkedHead = {
    authorization: `Bearer ${linked.key}`,
    "content-type": "application/json",
  };
  const peer = await fetch(
    `${honcho.url}/v3/workspaces/${encodeURIComponent(linked.workspace)}/peers`,
    { method: "POST", headers: linkedHead, body: JSON.stringify({ id: "bot-remote" }) },
  );
  expect(peer.ok, "the linked workspace has a peer").toBe(true);
  const made = await fetch(
    `${honcho.url}/v3/workspaces/${encodeURIComponent(linked.workspace)}/conclusions`,
    {
      method: "POST",
      headers: linkedHead,
      body: JSON.stringify({
        conclusions: [{ content: factText, observer_id: "bot-remote", observed_id: "bot-remote" }],
      }),
    },
  );
  expect(made.ok, "the linked workspace has a fact").toBe(true);

  await page.goto("/settings/memory");
  const form = page.locator("#memory-linked-add");
  await expect(form).toBeVisible({ timeout: 60_000 });
  const inputs = form.locator("input");
  await inputs.nth(0).fill("Staff laptop", ACT);
  await inputs.nth(1).fill(linked.workspace, ACT);
  await inputs.nth(2).fill(linked.key, ACT);
  await inputs.nth(2).press("Enter");
  await expect(page.getByRole("button", { name: "Remove Staff laptop" })).toBeVisible({
    timeout: 60_000,
  });

  await page.goto("/company/memory");
  const section = page.locator("[data-linked-memory]").filter({ hasText: "Staff laptop" });
  await expect(section.getByText(factText)).toBeVisible({ timeout: 60_000 });

  await page.goto("/settings/memory");
  await page.getByRole("button", { name: "Remove Staff laptop" }).click(ACT);
  await expect(page.getByRole("button", { name: "Remove Staff laptop" })).toHaveCount(0, {
    timeout: 60_000,
  });
});

test("a team of the chart keeps a memory of its own, and the company picks which teams learn", async ({
  page,
  stack,
  owner,
}, info) => {
  if (!devHoncho()) {
    unreached(info, "team-memory", "no development Honcho: run `pnpm dev:honcho` once");
    test.skip();
    return;
  }
  const { cookies } = await owner.session();
  const chart = (await rpc(stack, "organization/chart", undefined, cookies)) as {
    members: { key: string; reportsTo: string | null }[];
  };
  const before =
    chart.members.find((each) => each.key === `bot:${fixtures.bora}`)?.reportsTo ?? null;
  const teamFact = `The ${tag} team ships from Izmir.`;
  // Bora reporting to Ada makes Ada lead a team.
  await rpc(
    stack,
    "organization/set",
    { key: `bot:${fixtures.bora}`, reportsTo: `bot:${fixtures.ada}` },
    cookies,
  );
  try {
    await page.goto("/company/memory");
    await page.locator(`[id="team-bot-${fixtures.ada}"]`).click({ timeout: 60_000 });
    const team = page.locator(`[data-learned="team:bot:${fixtures.ada}"]`);
    await expect(team).toBeVisible({ timeout: 60_000 });
    const add = team.locator("form").first().locator("input");
    await add.fill(teamFact, ACT);
    await add.press("Enter");
    await expect(
      team.locator("li", { has: page.locator("[data-fact]") }).filter({ hasText: teamFact }),
    ).toHaveCount(1, { timeout: 60_000 });

    await page.goto("/settings/memory");
    const learning = page.locator("#memory-team-learning");
    await expect(learning.locator('input[value="nearest"]')).toBeChecked({ timeout: 60_000 });
    await learning.locator("label", { has: page.locator('input[value="every"]') }).click(ACT);
    await expect(learning.locator('input[value="every"]')).toBeChecked();
    await expect
      .poll(
        async () =>
          ((await rpc(stack, "memory/service", undefined, cookies)) as { teamLearning?: string })
            .teamLearning,
      )
      .toBe("every");
  } finally {
    await rpc(stack, "memory/setTeamLearning", { teamLearning: "nearest" }, cookies).catch(
      () => undefined,
    );
    await rpc(
      stack,
      "organization/set",
      { key: `bot:${fixtures.bora}`, reportsTo: before },
      cookies,
    );
  }
});

test("memory turned off sends the Bots back to their own notes", async ({ page }, info) => {
  if (!devHoncho()) {
    unreached(info, "memory-turned-off", "no development Honcho: run `pnpm dev:honcho` once");
    test.skip();
    return;
  }
  await page.goto("/settings/memory");
  await expect(page.locator("#memory-turn-off button")).toBeVisible({ timeout: 60_000 });
  await page.locator("#memory-turn-off button").click(ACT);
  await expect(turnOnForm(page)).toBeVisible({ timeout: 300_000 });
  await page.goto("/company/memory");
  await expect(company(page)).toHaveCount(0, { timeout: 60_000 });
});
