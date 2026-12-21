import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type ElectronApplication } from "@playwright/test";

import type { StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import {
  desktopLauncher,
  prepareDesktop,
  serveCompanyManifest,
  signInDesktop,
} from "../desktop/launcher.ts";

/** Another origin on the same host detects a shared cookie partition on every reload. */
export async function desktopControl(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  primary: string,
) {
  const session = await prepareDesktop();
  const scratch = mkdtempSync(join(tmpdir(), "novogent-company-windows-"));
  const config = join(scratch, "config");
  let leaked = false;
  const control = createServer((request, response) => {
    if (request.headers.cookie || request.headers.authorization) leaked = true;
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(`<!doctype html><html lang="en"><title>Control</title><body><h1>Other company</h1>
      <script>window.novogentDesktop?.onOpen(() => document.body.dataset.opened = "true");</script></body></html>`);
  });
  let shell: ElectronApplication | undefined;
  const stop = async () => {
    try {
      await shell?.close();
    } finally {
      control.close();
      await session.stop();
      rmSync(scratch, { recursive: true, force: true });
    }
  };
  try {
    control.listen(0, "localhost");
    await once(control, "listening");
    const address = control.address();
    if (!address || typeof address === "string") throw new Error("Missing control server");
    const other = "http://localhost:" + address.port;
    const companies = [stack.web, other].map((server) => ({ id: randomUUID(), server }));
    mkdirSync(config);
    writeFileSync(join(scratch, "desktop.json"), JSON.stringify({ companies, language: "en" }));
    const app = await desktopLauncher(session, config)(scratch, "en");
    shell = app;
    const windowAt = (origin: string) =>
      app.windows().find((page) => page.url().startsWith(origin + "/"));
    await expect
      .poll(() => Boolean(windowAt(stack.web) && windowAt(other)), { timeout: 60_000 })
      .toBe(true);
    const page = windowAt(stack.web);
    const separate = windowAt(other);
    if (!page || !separate) throw new Error("Missing desktop company");
    await signInDesktop(app, page, stack, cookies);
    await expect(page.locator(`a[href="/bots/${primary}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    const check = async () => {
      await expect(separate.locator("body")).not.toHaveAttribute("data-opened", "true");
      await separate.reload();
      await expect(separate.locator("h1")).toHaveText("Other company");
      expect(await separate.evaluate(() => typeof window.novogentDesktop?.onOpen)).toBe("function");
      expect(leaked).toBe(false);
    };
    await check();
    return { page, check, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
