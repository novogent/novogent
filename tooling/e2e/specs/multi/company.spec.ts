import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { lstatSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { listedBots, botByProfile, createOwner, newCredentials, rpc } from "../../src/account.ts";
import { browserKeys, fakePushManager, pushService, turnOnNotes } from "../../src/push.ts";
import { requireBotChannel, startStack, type Stack } from "../../src/stack/stack.ts";
import { devHermesHome, devHermesVariant, repository, runPaths } from "../../src/paths.ts";
import { expect, test as base } from "../../src/test.ts";
import { desktopControl } from "./desktop.ts";

// The plugin keeps checking this company's revision even after its last peer leaves.
// Only retire the test's own marker after the disposable server stops.
async function stopCompany(stack: Stack, marker: string) {
  let owned;
  try {
    owned = lstatSync(marker, { throwIfNoEntry: false });
    if (owned) {
      requireBotChannel(stack);
      if (!owned.isFile() || realpathSync(marker) !== marker)
        throw new Error("Unexpected primary policy marker");
    }
  } finally {
    await stack.stop();
  }
  if (!owned) return;
  const current = lstatSync(marker);
  if (current.ino !== owned.ino || current.dev !== owned.dev)
    throw new Error("The primary policy marker changed during shutdown");
  unlinkSync(marker);
}

// This worker owns the server process so it can restart just its disposable company.
const test = base.extend<Record<never, never>, { stack: Stack }>({
  stack: [
    // oxlint-disable-next-line no-empty-pattern -- Playwright reads fixture dependencies from this pattern.
    async ({}, use) => {
      const run = runPaths();
      const marker = join(devHermesHome, "novogent", "authority.json");
      if (devHermesVariant !== "primary" || lstatSync(marker, { throwIfNoEntry: false }))
        throw new Error("The primary smoke root must be free");
      const stack = await startStack({
        webMode: "dev",
        logDir: run.logs,
        buildDir: resolve(run.dir, "web-build"),
      });
      try {
        await use(stack);
      } finally {
        await stopCompany(stack, marker);
      }
    },
    { scope: "worker" },
  ],
  owner: [
    async ({ stack }, use) => {
      await use(createOwner(stack, newCredentials()));
    },
    { scope: "worker" },
  ],
});

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Missing company result");
  return Object.fromEntries(Object.entries(value));
}
function field(value: unknown, key = "id") {
  const item = record(value)[key];
  if (typeof item !== "string" || !item) throw new Error("Expected " + key);
  return item;
}

function companion() {
  const child = fork("scripts/smoke-companion.ts", [], {
    cwd: join(repository, "apps", "server"),
    execArgv: ["--import", "tsx"],
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  const done = once(child, "exit");
  const request = async (message?: object | string): Promise<unknown> => {
    const timeout = AbortSignal.timeout(90_000);
    const response = once(child, "message", { signal: timeout });
    if (message) child.send(message);
    const value: unknown = await Promise.race([
      response.then(([data]) => data),
      done.then(() => {
        throw new Error("Companion stopped");
      }),
    ]);
    if (value && typeof value === "object" && "failure" in value)
      throw new Error(
        "Companion rejected " +
          (typeof message === "string" ? message : "request") +
          ": " +
          field(value, "failure"),
      );
    return value;
  };
  return {
    ready: request(),
    request,
    async stop() {
      if (child.connected) child.disconnect();
      const [code] = await done;
      expect(code).toBe(0);
    },
  };
}

test.use({ serviceWorkers: "allow" });

test("namesakes share a goal, survive a lost connection and retire one installation", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  test.setTimeout(540_000);
  const { cookies } = await owner.session();
  const call = (path: string, input?: unknown) => rpc(stack, path, input, cookies, 120_000);
  const main = botByProfile(await listedBots(stack, cookies), "ada").id;
  const tag = randomUUID().slice(-8);
  const label = "Studio " + tag;
  const file = "orders-" + tag + ".md";
  const title = "Smoke card " + tag;
  const machines = async () => {
    const rows = await call("settings/machines");
    if (!Array.isArray(rows)) throw new Error("Missing machines");
    return rows.map(record);
  };
  const service = await pushService();
  const browser = browserKeys();
  const host = companion();
  let desktop: Awaited<ReturnType<typeof desktopControl>> | undefined;
  let card: string | undefined;
  let paused = false;
  try {
    await host.ready;
    desktop = await desktopControl(stack, cookies, main);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings/server");
    await page.locator("#pair-machine").press("Enter");
    await page.locator("#machine-label").fill(label);
    await page.locator("#issue-machine-code").press("Enter");
    const code = await page.locator("#machine-code").textContent();
    await page.keyboard.press("Escape");
    await expect(page.locator("#machine-code")).toHaveCount(0);
    requireBotChannel(stack);
    await host.request({ code, origin: stack.server.replace("localhost", "127.0.0.1") });
    const machine = (await machines()).find((item) => item.label === label);
    const installation = field(machine);
    const state = async () => (await machines()).find((item) => item.id === installation)?.state;
    await host.request("connect");
    await expect.poll(state, { timeout: 60_000 }).toBe("online");
    const both = (await listedBots(stack, cookies)).filter((bot) => bot.profileName === "ada");
    expect(both).toHaveLength(2);
    const remote = both.find((bot) => bot.id !== main)?.id;
    if (!remote) throw new Error("Missing companion Bot");
    writeFileSync(join(stack.workspace, file), "6 orders\n", { flag: "wx", mode: 0o600 });
    const usage = async () => {
      const snapshot = record(await call("budget/usage", { days: 7 }));
      const bots = snapshot.byBot;
      if (!Array.isArray(bots) || !Array.isArray(snapshot.missing))
        throw new Error("Missing usage");
      expect(snapshot.missing).not.toContain(remote);
      const readings = bots.filter((bot) => field(bot, "botId") === remote);
      expect(readings.length).toBeLessThanOrEqual(1);
      const row = readings[0] ? record(readings[0]) : { calls: 0, cost: 0 };
      if (typeof row.calls !== "number" || typeof row.cost !== "number")
        throw new Error("Missing billing data");
      return { calls: row.calls, cost: row.cost };
    };
    const before = await usage();
    await page.goto("/bots/" + remote);
    const composer = page.locator("#composer");
    await expect(composer).toBeVisible({ timeout: 60_000 });
    const message = "Check orders " + tag;
    await page
      .locator('form:has(#composer) input[type="file"]')
      .setInputFiles(join(stack.workspace, file));
    await expect(page.locator("form:has(#composer) ul li")).toHaveCount(1);
    await expect(page.locator('form:has(#composer) [role="status"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    await composer.fill(message);
    const sent = page.waitForResponse(
      (response) => response.url().includes("/rpc/bots/send") && response.ok(),
      { timeout: 60_000 },
    );
    await composer.press("Enter");
    await sent;
    const attached = page
      .locator('[data-role="user"]')
      .filter({ hasText: message })
      .last()
      .locator("[data-attached]");
    await expect(attached).toContainText(file, { timeout: 45_000 });
    await expect
      .poll(async () => (await usage()).calls, { timeout: 60_000, intervals: [2000] })
      .toBe(before.calls + 1);
    const after = await usage();
    expect(after.calls).toBe(before.calls + 1);
    expect(after.cost).toBeGreaterThan(before.cost);
    await page.reload();
    await expect(attached).toContainText(file, { timeout: 45_000 });
    await page.setViewportSize({ width: 1280, height: 800 });
    await attached.click();
    await expect(page.locator("aside[data-chat-panel] [data-panel-reader]")).toContainText(
      "6 orders",
      { timeout: 45_000 },
    );
    await desktop.page.goto(new URL("/bots/" + remote, stack.web).href);
    await expect(
      desktop.page
        .locator('[data-role="user"]')
        .filter({ hasText: message })
        .last()
        .locator("[data-attached]"),
    ).toContainText(file, { timeout: 60_000 });
    const settings = new URL("/settings/server", stack.web).href;
    await desktop.page.goto(settings);
    await expect(desktop.page.locator("#hermes-machines")).toContainText(label, {
      timeout: 60_000,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.context().grantPermissions(["notifications"]);
    await fakePushManager(page, service.endpoint, browser.keys);
    await turnOnNotes(page);
    await expect(page.locator("#notifications-note")).toHaveAttribute("data-state", "on");
    await expect(page.locator('[id^="notifications-device-"]')).toHaveCount(1);
    const goal = field(
      await call("goals/save", {
        title: "Orders " + tag,
        unit: "orders",
        target: 10,
        sourceFile: file,
      }),
    );
    const tool = (name: string, args: object) => host.request({ name, args });
    card = field(
      await tool("assign_work", {
        assignee: main,
        title,
        body: "Write two lines for a test launch.",
        goal,
        goal_mode: false,
      }),
      "card_id",
    );
    const question = "Proceed " + tag;
    await tool("escalate", {
      title: question,
      options: ["First", "Second"],
      recommendation: "1",
      cost_of_waiting: "Pause the test",
      silence_default: "2",
      deadline_minutes: 30,
    });
    await expect.poll(state, { timeout: 30_000 }).toBe("offline");
    const decisions = record(
      await call("company/decisions", { query: question, limit: 10 }),
    ).decisions;
    expect(decisions).toMatchObject([{ title: question, bot: remote, status: "pending" }]);
    if (!Array.isArray(decisions)) throw new Error("Missing decisions");
    const decision = field(decisions[0]);
    await expect(
      call("settings/manageMachine", { id: installation, action: "revoke" }),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
    const alerts = () =>
      service.received
        .map((item) => record(browser.open(item.body)))
        .filter((note) => note.tag === "novogent-decision-" + decision);
    await expect.poll(() => alerts().length, { timeout: 45_000 }).toBe(1);
    expect(alerts()[0]?.href).toBe("/company/decisions/" + decision);
    expect(record(await call("budget/usage", { days: 7 })).missing).toContain(remote);
    const readDecision = () => call("company/decision", { id: decision });
    expect(await call("company/answer", { id: decision, choice: "1" })).toMatchObject({
      bot: remote,
      status: "settled",
      delivered: false,
    });
    expect(await call("files/readText", { path: file })).toMatchObject({ text: "6 orders\n" });
    const readCard = () => call("board/card", { id: card });
    await expect
      .poll(async () => record(await readCard()).status, { timeout: 120_000, intervals: [1500] })
      .toBe("done");
    expect(await readCard()).toMatchObject({ botId: main, title });
    await page.goto("/board/" + card);
    for (const kind of ["started", "completed"])
      await expect(page.locator(`#card-history li[data-kind="${kind}"]`)).toHaveCount(1, {
        timeout: 45_000,
      });
    paused = true;
    await call("budget/pauseAll");
    await desktop.check();
    await stack.restartServer();
    expect(await readDecision()).toMatchObject({
      status: "settled",
      bot: remote,
      delivered: false,
    });
    expect(await readCard()).toMatchObject({ botId: main, status: "done" });
    expect(await state()).toBe("offline");
    await host.request("connect");
    await expect.poll(state, { timeout: 60_000 }).toBe("online");
    await expect
      .poll(async () => record(await call("budget/state")).pauseDelivery, { timeout: 60_000 })
      .toMatchObject({ total: 2, confirmed: 2, pending: 0, failed: 0 });
    await call("budget/resumeAll");
    paused = false;
    await expect
      .poll(async () => record(await readDecision()).delivered, {
        timeout: 90_000,
        intervals: [1500],
      })
      .toBe(true);
    expect(await tool("report_metric", { goal, value: 6, source_file: file })).toMatchObject({
      recorded: true,
    });
    const goals = record(await call("goals/state")).goals;
    if (!Array.isArray(goals)) throw new Error("Missing goals");
    expect(goals.find((value) => field(value) === goal)).toMatchObject({
      recent: [{ value: 6, by: { id: remote }, sourceFile: file }],
      work: [{ cardId: card, assignedBy: remote, assignee: main }],
    });
    await capture("paired-machines", async (each) => {
      await each.goto("/settings/server");
      await expect(each.locator("#hermes-machines")).toContainText(label, { timeout: 45_000 });
    });
    await call("settings/manageMachine", { id: installation, action: "revoke" });
    await host.request("drop");
    await host.request("revoked");
    expect(botByProfile(await listedBots(stack, cookies), "ada").id).toBe(main);
    expect(await readDecision()).toMatchObject({ status: "settled", bot: remote, delivered: true });
    expect(alerts()).toHaveLength(1);
    await desktop.page.goto(settings);
    await expect(desktop.page.locator("#pair-machine")).toBeVisible({ timeout: 60_000 });
    await expect(desktop.page.locator("#hermes-machines")).not.toContainText(label);
    await desktop.check();
    const db = new DatabaseSync(resolve(stack.workspace, "../../novogent.db"), { readOnly: true });
    try {
      const history = db
        .prepare("SELECT action FROM hermes_trust_event WHERE installation_id=? ORDER BY at")
        .all(installation);
      expect(history.map((item) => item.action)).toEqual(["pair", "revoke"]);
      expect(
        db
          .prepare(
            "SELECT count(*) n FROM decision WHERE id=? AND bot_id=? AND delivered_at IS NOT NULL",
          )
          .get(decision, remote)?.n,
      ).toBe(1);
    } finally {
      db.close();
    }
  } finally {
    try {
      if (paused) await call("budget/resumeAll");
      if (card) await call("board/move", { id: card, to: "archived" });
    } finally {
      await Promise.all([host.stop(), service.close(), desktop?.stop()]);
    }
  }
});
