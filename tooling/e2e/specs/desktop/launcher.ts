import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { _electron, expect, type ElectronApplication, type Page } from "@playwright/test";
import { answerDesktopCode, type StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";

import { repository } from "../../src/paths.ts";
import { type DesktopSession, openDesktopSession } from "./session.ts";

export const appDir = resolve(repository, "apps/desktop");
const quiet = resolve(import.meta.dirname, "quiet.cjs");
const electronBinary: unknown = createRequire(resolve(appDir, "package.json"))("electron");

export function serveCompanyManifest(request: IncomingMessage, response: ServerResponse) {
  if (request.url !== "/manifest.webmanifest") return false;
  response.writeHead(200, { "content-type": "application/manifest+json" });
  response.end(JSON.stringify({ name: "Novogent" }));
  return true;
}

export async function prepareDesktop() {
  // Not the blocking call: the server closes idle connections meanwhile, and a stopped process
  // would not notice and send its next request on one of them.
  await promisify(execFile)("pnpm", ["--filter", "desktop", "build"], {
    cwd: repository,
    maxBuffer: 16 << 20,
  });
  return openDesktopSession();
}

export function desktopLauncher(session: DesktopSession, configHome: string) {
  /**
   * Starts the app on `userData` with the system language `language`; links to the browser are
   * recorded. `home` is the folder it finds this computer's Novogent in, instead of the usual one.
   */
  return async function launch(
    userData: string,
    language: "en" | "tr",
    switches: string[] = [],
    home?: string,
  ): Promise<ElectronApplication> {
    if (typeof electronBinary !== "string") throw new Error("apps/desktop has no Electron binary.");
    // An empty path would open the app on the person's own data.
    if (!userData) throw new Error("The app needs a data folder of its own.");
    const locale = language === "tr" ? "tr_TR" : "en_US";
    const app = await _electron.launch({
      executablePath: electronBinary,
      args: [
        ...(session.quiet ? ["-r", quiet] : []),
        appDir,
        `--user-data-dir=${userData}`,
        ...switches,
      ],
      env: {
        ...session.env,
        XDG_CONFIG_HOME: configHome,
        LANGUAGE: `${locale}:${language}`,
        LANG: `${locale}.UTF-8`,
        ...(home ? { NOVOGENT_HOME: home } : {}),
      },
      timeout: 60_000,
    });
    await app.evaluate(({ shell, Tray }) => {
      // Playwright cannot reach the menu bar. The app names what waits on its icon at every change.
      const { setToolTip } = Tray.prototype;
      Tray.prototype.setToolTip = function (this: Electron.Tray, text: string) {
        Object.assign(globalThis, { novogentTray: this });
        setToolTip.call(this, text);
      };
      const opened: string[] = [];
      Object.assign(globalThis, { novogentOpened: opened });
      shell.openExternal = async (url: string) => {
        opened.push(url);
      };
    });
    return app;
  };
}

export async function signInDesktop(
  app: ElectronApplication,
  page: Page,
  stack: StackUrls,
  cookies: readonly StateCookie[],
) {
  await page.locator('button[name="browser"]').click();
  await expect(page.locator("#desktop-code")).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await opened(app)).length).toBe(1);
  const [approval = ""] = await opened(app);
  const target = new URL(approval);
  const code = target.searchParams.get("user_code");
  if (target.origin !== stack.web || target.pathname !== "/device" || !code)
    throw new Error("Missing desktop approval");
  await answerDesktopCode(stack, cookies, code, true);
}

export const opened = (app: ElectronApplication) =>
  app.evaluate(() => [...((globalThis as { novogentOpened?: string[] }).novogentOpened ?? [])]);
