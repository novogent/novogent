import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import { expect, test } from "../../src/test.ts";
import { desktopLauncher, prepareDesktop, serveCompanyManifest } from "./launcher.ts";

// A page whose process crashes. Playwright does not follow a page over a crash, so the main
// process reads what the window shows after it.

const crash = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.forcefullyCrashRenderer(),
  );

/** The heading of the first window's page, or null while it has none. */
const heading = (app: ElectronApplication) =>
  app.evaluate(async ({ BrowserWindow }) => {
    const contents = BrowserWindow.getAllWindows()[0]?.webContents;
    if (!contents || contents.isCrashed() || contents.isLoading()) return null;
    const text: unknown = await contents.executeJavaScript(
      `document.querySelector("h1")?.textContent ?? null`,
    );
    return text;
  });

test("a crashed page loads again, and the second crash in a minute says so", async () => {
  test.setTimeout(180_000);
  const scratch = mkdtempSync(join(tmpdir(), "novogent-desktop-e2e-"));
  let loads = 0;
  const server = createServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    if (request.url !== "/") {
      response.writeHead(404).end();
      return;
    }
    loads += 1;
    response.writeHead(200, { "content-type": "text/html" }).end(`<h1>Load ${loads}</h1>`);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  const session = await prepareDesktop();
  try {
    const data = join(scratch, "data");
    mkdirSync(data, { recursive: true });
    writeFileSync(
      join(data, "desktop.json"),
      JSON.stringify({
        companies: [{ id: randomUUID(), server: `http://127.0.0.1:${port}` }],
        language: "en",
      }),
    );
    const app = await desktopLauncher(session, scratch)(data, "en");
    try {
      await expect.poll(() => heading(app), { timeout: 60_000 }).toBe("Load 1");
      await crash(app);
      await expect.poll(() => heading(app), { timeout: 30_000 }).toBe("Load 2");
      await crash(app);
      await expect.poll(() => heading(app), { timeout: 30_000 }).toBe("This page stopped");
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.webContents.executeJavaScript(
          `document.querySelector("#retry").click()`,
        ),
      );
      await expect.poll(() => heading(app), { timeout: 30_000 }).toBe("Load 3");
      // Within the same minute, so the window must not stay empty.
      await crash(app);
      await expect.poll(() => heading(app), { timeout: 30_000 }).toBe("This page stopped");
    } finally {
      await app.close();
    }
  } finally {
    await session.stop();
    server.closeAllConnections();
    server.close();
    rmSync(scratch, { recursive: true, force: true });
  }
});
