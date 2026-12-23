import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { ElectronApplication, Page } from "@playwright/test";

import { describeViolations, scanAtRest, violationsOf, wcagTags } from "../../src/accessibility.ts";
import {
  createBot,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";
import { desktopLauncher, prepareDesktop, signInDesktop } from "./launcher.ts";
import type { DesktopSession } from "./session.ts";

// A Bot on the person's computer (ADR-031), through every part: the message, the mark, the server,
// the development Hermes with the fake model, the plugin and the app. Commands run in a temporary
// home. The system's question is answered here, by the test, because nothing can press it.

test.describe.configure({ timeout: 420_000 });

const tag = randomBytes(3).toString("hex");
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "novogent-desktop-device-")));
const home = join(scratch, "home");
const data = join(scratch, "data");
let session: DesktopSession;
let app: ElectronApplication | null = null;
let bot = "";

test.beforeAll(async ({ stack, owner }) => {
  mkdirSync(home);
  mkdirSync(data);
  session = await prepareDesktop();
  const name = `device-${tag}`;
  const draft = { profileName: name, name, hue: 200, role: "", soul: "" };
  bot = await createBot(stack, draft, (await owner.session()).cookies);
});
test.afterAll(async ({ stack, owner }) => {
  await app?.close().catch(() => undefined);
  await session?.stop();
  rmSync(scratch, { recursive: true, force: true });
  if (bot)
    await rpc(
      stack,
      "botAdmin/delete",
      { botId: bot },
      (await owner.session()).cookies,
      300_000,
    ).catch(() => undefined);
});

const log = (page: Page) => page.getByRole("log");

async function openChat(page: Page, web: string): Promise<void> {
  await page.goto(`${web}/bots/${bot}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
}

/** Has the Bot run `command` on the person's computer; the fake model repeats what came back. */
async function asks(page: Page, command: string): Promise<void> {
  const args = JSON.stringify({ command, device: "user" });
  await page.locator("#composer").fill(`Do it [[scenario: call terminal|${args}]]`);
  await page.locator("#composer").press("Enter");
}

/** Waits for the reply to the `count`th message of the conversation. */
const answered = (page: Page, count: number) =>
  expect(log(page).getByText("The tool says:")).toHaveCount(count, { timeout: 120_000 });

test("a message from the app works on this computer, one from a browser does not", async ({
  stack,
  owner,
  page: browser,
}) => {
  const { cookies } = await owner.session();
  const company = { id: randomUUID(), server: new URL(stack.web).origin };
  writeFileSync(
    join(data, "desktop.json"),
    JSON.stringify({ companies: [company], language: "en" }),
  );
  const own = { ...session, env: { ...session.env, HOME: home } };
  app = await desktopLauncher(own, data)(data, "en", ["--use-mock-keychain"]);
  const shell = app;
  // The question is kept as asked and answered "Allow" after the second an accident is ignored for.
  await shell.evaluate(({ dialog }) => {
    const asked: unknown[] = [];
    Object.assign(globalThis, { deviceAsked: asked });
    const answer = async (...given: unknown[]) => {
      asked.push(given.at(-1));
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      return { response: 1, checkboxChecked: false };
    };
    Object.assign(dialog, { showMessageBox: answer });
  });
  const asked = () =>
    shell.evaluate(() => (globalThis as unknown as { deviceAsked: unknown[] }).deviceAsked);
  const page = await shell.firstWindow();
  await signInDesktop(shell, page, stack, cookies);
  await expect(page.locator(`a[href="/bots/${bot}"]`).first()).toBeVisible({ timeout: 60_000 });

  await openChat(page, stack.web);
  await asks(page, "echo reached > app.txt");
  await answered(page, 1);
  expect(readFileSync(join(home, "app.txt"), "utf8").trim()).toBe("reached");
  expect(await asked()).toHaveLength(1);
  const step = log(page).getByText("On your computer");
  await expect(step.first()).toBeVisible();
  await page.reload();
  await expect(step.first(), "a reloaded step says it too").toBeVisible({ timeout: 60_000 });

  await openChat(browser, stack.web);
  await asks(browser, "echo reached > browser.txt");
  await answered(browser, 2);
  expect(readdirSync(home)).not.toContain("browser.txt");
  expect(await asked(), "nobody is asked for a browser's message").toHaveLength(1);

  // The app's own window: the page only opens it.
  await page.goto(`${stack.web}/bots/${bot}/computer`);
  const [ours] = await Promise.all([
    shell.waitForEvent("window"),
    page.locator("#your-computer").click({ timeout: 60_000 }),
  ]);
  const allowed = ours.locator('[role="switch"]');
  await expect(allowed).toHaveAttribute("aria-checked", "true");
  await expect(ours.locator("#runs li")).toHaveCount(1);
  for (const colorScheme of ["light", "dark"] as const) {
    await ours.emulateMedia({ colorScheme });
    // Electron gives axe no second page to finish in.
    const found = await scanAtRest(ours, async () => {
      const run = new AxeBuilder({ page: ours }).withTags([...wcagTags]).setLegacyMode();
      return violationsOf((await run.analyze()).violations);
    });
    expect(found, describeViolations(found)).toEqual([]);
  }
  await allowed.click();
  await expect(allowed).toHaveAttribute("aria-checked", "false");
  await openChat(page, stack.web);
  await asks(page, "echo reached > off.txt");
  await answered(page, 3);
  expect(readdirSync(home)).not.toContain("off.txt");

  await allowed.click();
  await expect(allowed).toHaveAttribute("aria-checked", "true");
  await asks(page, "echo started > started.txt; sleep 60; echo late > late.txt");
  await expect.poll(() => existsSync(join(home, "started.txt")), { timeout: 60_000 }).toBe(true);
  await ours.locator("#stop").click();
  await answered(page, 4);
  expect(readdirSync(home)).not.toContain("late.txt");

  // Once somebody else works with the Bot, the yes given before opens nothing.
  const rights = { message: true, share: false, assign: false, manage: false };
  const token = await createInvitationToken(stack, cookies, "Device member", [
    { botId: bot, rights },
  ]);
  await signUp(stack, newCredentials("Device member"), token);
  await asks(page, "echo reached > shared.txt");
  await answered(page, 5);
  expect(readdirSync(home)).not.toContain("shared.txt");
  await page.goto(`${stack.web}/bots/${bot}/computer`);
  await expect(page.getByText("can’t work on this computer")).toBeVisible({ timeout: 60_000 });

  const changes = JSON.stringify(await rpc(stack, "company/audit", {}, cookies));
  expect(changes).toContain('"personComputer"');
  expect(changes, "the change log holds no command").not.toContain("echo reached");
});
