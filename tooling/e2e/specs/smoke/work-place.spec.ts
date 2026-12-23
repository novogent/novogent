import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// The rule on which computers Bots may work (ADR-031), on the development Hermes with the fake
// model. The owner sees what stops before Bots are held to their own computer; then a cloud browser
// that a key alone chooses, a saved SSH machine and a place over SSH are each refused in a chat, a
// move there is refused by the server, and an invited member reads the choice and cannot change it.
// Undoing the change turns the rule off. The choice between saves at once and leaves the other
// places open. The keys and addresses are made up. Elements are found by id and data attributes,
// never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const cloud = `cloud-${tag}`;
const remote = `remote-${tag}`;
const PERSON = `Smoke place ${tag}`;
const RULE_FILE = join(devHermesHome, "novogent", "work-place.json");
const MACHINES_FILE = join(devHermesHome, "gateway-connections.json");
const MACHINE = `Build box ${tag}`;

const ids = { cloud: "", remote: "" };
let member: StateCookie[] = [];
let savedMachine = false;

const hermes = (...args: string[]) =>
  execFileSync("hermes", args, {
    env: { ...process.env, HERMES_HOME: devHermesHome, HERMES_GATEWAY_LOCK_DIR: devHermesLocks },
    stdio: "ignore",
    timeout: 60_000,
  });
const ruleFile = (): unknown => JSON.parse(readFileSync(RULE_FILE, "utf8"));
const log = (page: Page) => page.getByRole("log");
const rule = (page: Page) => page.locator('form#policy [data-section="work-place"]');
const ruleValue = (page: Page, value: "people" | "workspace" | "one") =>
  rule(page).locator(`input[value="${value}"]`);
const chooseRule = (page: Page, value: "people" | "workspace" | "one") =>
  rule(page)
    .locator("label", { has: page.locator(`input[value="${value}"]`) })
    .click();

async function openPolicy(page: Page): Promise<void> {
  await page.goto("/company/policy");
  await expect(page.locator('form#policy [data-level="act"]')).toBeVisible({ timeout: 60_000 });
  // The wide page shows one part of the policy at a time; a phone shows every part at once.
  const safety = page.locator('form#policy [data-group="safety"]');
  if (await safety.isVisible()) await safety.click();
  await expect(rule(page)).toBeVisible();
}

/** Has the Bot call a tool with the fake model, whose reply repeats what the tool answered. */
async function calls(page: Page, botId: string, tool: string, args: object): Promise<void> {
  await page.goto(`/bots/${botId}`);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(`Do it [[scenario: call ${tool}|${JSON.stringify(args)}]]`);
  await composer.press("Enter");
  await expect(log(page).locator("article").last()).toContainText("The tool says:", {
    timeout: 120_000,
  });
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const make = (profileName: string) =>
    createBot(stack, { profileName, name: profileName, hue: 200, role: "", soul: "" }, cookies);
  ids.cloud = await make(cloud);
  ids.remote = await make(remote);
  hermes("-p", cloud, "config", "set", "BROWSER_USE_API_KEY", "bu_not_a_key");
  hermes("-p", remote, "config", "set", "terminal.ssh_host", "ssh.example");
  hermes("-p", remote, "config", "set", "terminal.ssh_user", "someone");
  hermes("-p", remote, "config", "set", "terminal.backend", "ssh");
  if (existsSync(MACHINES_FILE)) throw new Error("The development Hermes already saves machines.");
  writeFileSync(
    MACHINES_FILE,
    JSON.stringify({
      connections: [
        {
          kind: "ssh",
          id: "build-box",
          label: MACHINE,
          host: "ssh.example",
          user: "someone",
          agentExec: true,
        },
      ],
    }),
  );
  savedMachine = true;
  const token = await createInvitationToken(stack, cookies, PERSON);
  member = await signUp(stack, newCredentials(PERSON), token);
});

test.afterAll(async ({ stack, owner }) => {
  if (savedMachine) rmSync(MACHINES_FILE, { force: true });
  const { cookies } = await owner.session();
  // Every Bot of the development Hermes reads this file, so the rule never outlives the run.
  await rpc(stack, "company/setWorkPlace", { value: "people" }, cookies, 120_000);
  for (const botId of Object.values(ids).filter(Boolean))
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
});

test("the owner sees what stops, turns the rule on, and a member cannot change it", async ({
  page,
  browser,
  stack,
}) => {
  await openPolicy(page);
  await expect(ruleValue(page, "people")).toBeChecked();
  await chooseRule(page, "one");
  const preview = page.locator("[data-own-computer-preview]");
  await expect(preview.locator(`[id="stops-${ids.remote}"]`)).toContainText("ssh", {
    timeout: 60_000,
  });
  await expect(preview.locator(`[id="stops-${ids.cloud}"]`)).toBeVisible();
  await expect(preview).toContainText(MACHINE);
  await expect(ruleValue(page, "people"), "looking changes nothing").toBeChecked();
  await page.locator('[data-action="turn-on-own-computer"]').click();
  await expect(preview).toHaveCount(0, { timeout: 60_000 });
  await expect(ruleValue(page, "one")).toBeChecked();
  expect(ruleFile()).toMatchObject({ value: "one" });

  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: member, origins: [] },
  });
  try {
    const view = await context.newPage();
    await openPolicy(view);
    await expect(ruleValue(view, "one")).toBeChecked();
    await expect(ruleValue(view, "people")).toBeDisabled();
  } finally {
    await context.close();
  }
});

test("a cloud browser, a saved machine and a place over SSH are each refused", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const answer = log(page).locator("article").last();
  const refused = "Bots work only on their own computer";

  await calls(page, ids.cloud, "browser_exec", { code: "print(1)" });
  await expect(answer).toContainText(refused);
  await calls(page, ids.cloud, "terminal", { command: "echo reached", device: "build-box" });
  await expect(answer).toContainText("It names another computer");
  await calls(page, ids.remote, "terminal", { command: "echo reached" });
  await expect(answer).toContainText("another place (ssh)");
  // The Bot's own computer still works.
  await calls(page, ids.cloud, "terminal", { command: "echo reached-$((40 + 2))" });
  await expect(answer).toContainText("reached-42");

  await expect(
    rpc(stack, "computer/setCommandPlace", { botId: ids.cloud, place: "ssh" }, cookies),
  ).rejects.toMatchObject({ code: "OWN_COMPUTER_ONLY" });
  await page.goto(`/bots/${ids.cloud}/computer`);
  await expect(page.locator('#command-places input[value="ssh"]')).toBeDisabled({
    timeout: 60_000,
  });
  await expect(page.locator("#command-places [data-own-computer]")).toBeVisible();
  await page.goto("/settings/server");
  await expect(page.locator("[data-own-computer]")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#pair-machine")).toBeDisabled();
});

test("a rule Hermes lost comes back by itself", async () => {
  writeFileSync(RULE_FILE, JSON.stringify({ value: "people" }));
  await expect.poll(ruleFile, { timeout: 60_000 }).toMatchObject({ value: "one" });
});

test("undoing the change turns the rule off", async ({ page }) => {
  await page.goto("/settings/changes");
  await page.locator('li[id^="change-"] [data-action="undo"]').first().click({ timeout: 60_000 });
  await expect.poll(ruleFile, { timeout: 30_000 }).toEqual({ value: "people", by: {} });
  await openPolicy(page);
  await expect(ruleValue(page, "people")).toBeChecked();
});

test("only the workspace's computers keeps a person's out and the other places open", async ({
  page,
}) => {
  await openPolicy(page);
  await chooseRule(page, "workspace");
  await expect(ruleValue(page, "workspace")).toBeChecked();
  await expect.poll(ruleFile, { timeout: 30_000 }).toMatchObject({ value: "workspace" });
  const answer = log(page).locator("article").last();
  await calls(page, ids.cloud, "terminal", { command: "echo reached", device: "user" });
  await expect(answer).toContainText("never on a person's own");
  await calls(page, ids.cloud, "terminal", { command: "echo reached-$((40 + 2))" });
  await expect(answer).toContainText("reached-42");
  await openPolicy(page);
  await chooseRule(page, "people");
  await expect.poll(ruleFile, { timeout: 30_000 }).toEqual({ value: "people", by: {} });
});

test("a rule of another installation holds the Bots until the owner removes it", async ({
  page,
}) => {
  // The stack's own rule is off, so the file is as a second installation on this Hermes leaves it.
  writeFileSync(RULE_FILE, JSON.stringify({ value: "one", by: { "another-installation": "one" } }));
  await openPolicy(page);
  await expect(ruleValue(page, "people")).toBeChecked();
  await page.locator('[data-other-rule] [data-action="lift-other-rule"]').click();
  await expect(page.locator("[data-other-rule]")).toHaveCount(0, { timeout: 30_000 });
  expect(ruleFile()).toEqual({ value: "people", by: {} });
});
