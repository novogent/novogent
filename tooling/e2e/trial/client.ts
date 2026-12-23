// The app's half of a desktop trial (.github/workflows/desktop-trial.yml): the finished app signs in
// to the workspace host.ts keeps and has a Bot work on this computer. Every step is checked, and
// the first that fails ends the trial. APP is the installed program, TRIAL_DIR what host.ts wrote.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

import { _electron, expect } from "@playwright/test";

import {
  answerDesktopCode,
  createInvitationToken,
  newCredentials,
  signUp,
  type StateCookie,
} from "../src/account.ts";

const { APP, TRIAL_DIR: dir } = process.env;
if (!APP || !dir) throw new Error("APP and TRIAL_DIR are needed");
const { origin, cookies, bot } = JSON.parse(readFileSync(join(dir, "workspace.json"), "utf8")) as {
  origin: string;
  cookies: StateCookie[];
  bot: string;
};
const urls = { web: origin, server: origin, ownerCode: "" };
const passed = (what: string) => console.log(`trial: ${what}`);

// Commands start in the person's own folder. The names are the trial's own and go at its end.
const tag = `novogent-trial-${Date.now().toString(36)}`;
const file = (name: string) => join(homedir(), `${tag}-${name}.txt`);
const files = ["ran", "started", "late", "shared"];
/** A length no other program on the computer sleeps for. */
const SLEEP_S = 97;
const sleeping = (): number => {
  try {
    const list =
      process.platform === "win32"
        ? execFileSync("tasklist", ["/FI", "IMAGENAME eq sleep.exe", "/NH"], { encoding: "utf8" })
        : execFileSync("pgrep", ["-fx", `sleep ${SLEEP_S}`], { encoding: "utf8" });
    return list.split("\n").filter((line) => /^(sleep\.exe|\d+)/.test(line)).length;
  } catch {
    // pgrep ends with 1 when it finds none.
    return 0;
  }
};

const data = mkdtempSync(join(tmpdir(), "novogent-trial-"));
writeFileSync(
  join(data, "desktop.json"),
  JSON.stringify({
    companies: [{ id: "8f8fb7e4-5a80-4f49-9df1-0a4f4ce9a0aa", server: origin }],
    language: "en",
  }),
);
interface Seen {
  trialOpened: string[];
  trialAsked: { message?: string; detail?: string }[];
}
const app = await _electron.launch({
  executablePath: APP,
  args: [`--user-data-dir=${data}`, "--use-mock-keychain"],
  timeout: 120_000,
});
try {
  const seen = () =>
    app.evaluate(() => {
      const { trialOpened, trialAsked } = globalThis as unknown as Seen;
      return { opened: trialOpened, asked: trialAsked };
    });
  // The question is answered "Allow" after the second in which the app ignores an accidental press.
  await app.evaluate(({ dialog, shell }) => {
    const kept: Seen = { trialOpened: [], trialAsked: [] };
    Object.assign(globalThis, kept);
    const open = async (url: string) => void kept.trialOpened.push(url);
    const answer = async (...given: unknown[]) => {
      kept.trialAsked.push(given.at(-1) as Seen["trialAsked"][number]);
      await new Promise((wake) => setTimeout(wake, 1_200));
      return { response: 1, checkboxChecked: false };
    };
    Object.assign(shell, { openExternal: open });
    Object.assign(dialog, { showMessageBox: answer });
  });
  const about = await app.evaluate(({ app: own }) => ({
    packaged: own.isPackaged,
    version: own.getVersion(),
    system: `${process.platform} ${process.arch} ${process.getSystemVersion()}`,
  }));
  expect(about.packaged).toBe(true);
  passed(`the finished app ${about.version} opened on ${about.system}`);

  const page = await app.firstWindow();
  try {
    await page.locator('button[name="browser"]').click({ timeout: 120_000 });
    await expect.poll(async () => (await seen()).opened.length, { timeout: 60_000 }).toBe(1);
    const [approval = ""] = (await seen()).opened;
    const code = new URL(approval).searchParams.get("user_code") ?? "";
    await answerDesktopCode(urls, cookies, code, true);
    await expect(page.locator(`a[href="/bots/${bot}"]`).first()).toBeVisible({ timeout: 120_000 });
    passed(`it signed in at ${origin}`);

    const log = page.getByRole("log");
    const openChat = async () => {
      await page.goto(`${origin}/bots/${bot}`);
      await expect(page.locator("#composer")).toBeVisible({ timeout: 120_000 });
    };
    const ask = async (command: string) => {
      const call = JSON.stringify({ command, device: "user" });
      await page.locator("#composer").fill(`Do it [[scenario: call terminal|${call}]]`);
      await page.locator("#composer").press("Enter");
    };
    const answered = (times: number) =>
      expect(log.getByText("The tool says:")).toHaveCount(times, { timeout: 180_000 });

    await openChat();
    await ask(`uname -s > ${tag}-ran.txt; pwd >> ${tag}-ran.txt`);
    await answered(1);
    expect(existsSync(file("ran")), await log.innerText()).toBe(true);
    const { asked } = await seen();
    expect(asked).toHaveLength(1);
    expect(asked[0]?.detail).toContain(`${tag}-ran.txt`);
    passed("it asked once, naming the command, and was allowed");
    passed(
      `the command ran here: ${readFileSync(file("ran"), "utf8").trim().replace(/\s+/g, " ")}`,
    );

    await ask(`echo a > ${tag}-started.txt; sleep ${SLEEP_S}; echo b > ${tag}-late.txt`);
    await expect.poll(() => existsSync(file("started")), { timeout: 120_000 }).toBe(true);
    await expect.poll(sleeping, { timeout: 10_000 }).toBeGreaterThan(0);
    await page.goto(`${origin}/bots/${bot}/computer`);
    const [ours] = await Promise.all([
      app.waitForEvent("window"),
      page.locator("#your-computer").click({ timeout: 120_000 }),
    ]);
    await ours.locator("#stop").click({ timeout: 60_000 });
    await expect.poll(sleeping, { timeout: 20_000 }).toBe(0);
    expect(existsSync(file("late"))).toBe(false);
    passed("the person stopped a running command, and none of its processes is left");

    const token = await createInvitationToken(urls, cookies, "member", [
      { botId: bot, rights: { message: true, share: false, assign: false, manage: false } },
    ]);
    await signUp(urls, newCredentials("member"), token);
    await openChat();
    await answered(2);
    await ask(`echo c > ${tag}-shared.txt`);
    await answered(3);
    expect(existsSync(file("shared"))).toBe(false);
    await page.goto(`${origin}/bots/${bot}/computer`);
    await expect(page.getByText("can’t work on this computer")).toBeVisible({ timeout: 120_000 });
    expect((await seen()).asked).toHaveLength(1);
    passed("a Bot a second person works with was refused, and its page says why");
  } catch (error) {
    await page.screenshot({ path: join(dir, "failed.png") }).catch(() => undefined);
    console.error("trial: failed at", page.url());
    throw error;
  }
  passed("every step passed");
} finally {
  await app.close().catch(() => undefined);
  for (const name of files) rmSync(file(name), { force: true });
  rmSync(data, { recursive: true, force: true, maxRetries: 5 });
}
