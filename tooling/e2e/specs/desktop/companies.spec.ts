import { cpSync, readdirSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import { describeViolations } from "../../src/accessibility.ts";
import { unreached } from "../../src/capture.ts";
import { expect, useDevelopmentBots } from "../../src/test.ts";
import { serveCompanyManifest } from "./launcher.ts";
import {
  FRAME,
  LOGO,
  clickMenu,
  menuLabels,
  openTrayPanel,
  scanInPage,
  shoot,
  storedCompanies,
  test,
  trayPanelShown,
  trayState,
  userDataDir,
} from "./window.ts";

const fixtures = useDevelopmentBots();

// Two companies in one desktop app, each in a window and session of its own.

let shell: ElectronApplication | null = null;

test("a second company opens in a window and session of its own, and the tray, menus and notes carry both", async ({
  stack,
  desktop: session,
  launch,
  shellData,
}, info) => {
  // A stand-in for another company's Novogent on the stack's host and another port: a session
  // shared with the first company would send it that company's sign-in cookie.
  const cookies: string[] = [];
  const secondBotId = "b~00000000000000000000000000000001";
  const standIn = createHttpServer((request, response) => {
    cookies.push(request.headers.cookie ?? "");
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>North</title></head>
<body><main><h1>Second company</h1></main><script>
const desktop = window.novogentDesktop;
desktop?.setAttention({ waiting: [{ id: "${secondBotId}", name: "Ada", line: "Wants your OK" }], unread: [], quickChat: { id: "${secondBotId}", name: "Ada" } });
desktop?.onOpen((request) => { document.body.dataset.opened = request.path; });
desktop?.onCompanies((list) => { document.body.dataset.companies = JSON.stringify(list); });
desktop?.setCompanyLook({ name: "North Coffee", hue: 40, colour: "#0ea5e9", logo: ${JSON.stringify(LOGO)} });
// An SVG is no logo the server would take, so the shell keeps the PNG.
desktop?.setCompanyLook({ name: "North Coffee", hue: 40, colour: "#0ea5e9", logo: "data:image/svg+xml;base64,PHN2Zy8+" });
</script></body></html>`);
  });
  await new Promise<void>((done) => standIn.listen(0, done));
  const address = standIn.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const first = new URL(stack.web).origin;
  const firstHost = new URL(stack.web).host;
  const second = `http://localhost:${address.port}`;
  // The second company has a name of its own. Beside another company the shell's own menus, tray
  // and notes add its host, since a page picks its name freely.
  const secondName = "North Coffee";
  const secondLabel = `${secondName} (${new URL(second).host})`;
  const data = userDataDir();
  cpSync(shellData, data, { recursive: true });
  const windowsOf = (app: ElectronApplication) =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => ({
        url: window.webContents.getURL(),
        visible: window.isVisible(),
      })),
    );
  const shown = async (app: ElectronApplication) =>
    (await windowsOf(app))
      .map(({ url, visible }) => {
        const who = url.startsWith(`${first}/`)
          ? "first"
          : url.startsWith(`${second}/`)
            ? "second"
            : url;
        return `${who} ${visible ? "shown" : "hidden"}`;
      })
      .sort();

  try {
    shell = await launch(data, "en");
    const app = shell;
    const page = await app.firstWindow();
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });

    // Add workspace… opens the address page in a window of its own. The company already in the app
    // brings its own window forward instead of a second one.
    let adding = app.waitForEvent("window");
    await clickMenu(app, { id: "add-company" });
    let add = await adding;
    await add.waitForURL("novogent-shell://setup/**");
    await expect(add.getByRole("heading", { level: 1 })).toHaveText("Add a workspace");
    await expect(add.locator("#back")).toHaveAccessibleName(`Back to ${firstHost}`);
    await shoot(app, add, info, "address-add", "en");
    await add.locator("#address").fill(stack.web);
    await add.keyboard.down("Enter");
    await expect.poll(() => add.isClosed(), { timeout: 30_000 }).toBe(true);
    expect(storedCompanies(data).companies).toHaveLength(1);

    adding = app.waitForEvent("window");
    await clickMenu(app, { id: "add-company" });
    add = await adding;
    await add.waitForURL("novogent-shell://setup/**");
    await add.locator("#address").fill(second);
    await add.locator("#address").press("Enter");
    await add.waitForURL(`${second}/`, { timeout: 30_000 });
    await expect(add.getByRole("heading", { level: 1 })).toHaveText("Second company");
    expect(
      await add.evaluate(() => typeof window.novogentDesktop?.setAttention),
      "the second company's page gets the bridge",
    ).toBe("function");
    expect(
      cookies.filter((cookie) => cookie.includes("better-auth")),
      "no request to the second company carried the first one's sign-in",
    ).toEqual([]);
    const added = storedCompanies(data);
    expect(added).toEqual({
      companies: [
        { id: expect.any(String), server: first },
        { id: expect.any(String), server: second },
      ],
      front: second,
    });
    const secondId = added.companies[1]?.id ?? "";
    expect(
      readdirSync(join(data, "Partitions")),
      "each company keeps its own session on disk",
    ).toEqual(expect.arrayContaining([`company-${added.companies[0]?.id}`, `company-${secondId}`]));

    // The tray counts both companies, each company's Bots under its name, with an Open for each.
    if (session.recording) {
      await expect
        .poll(() => trayState(session).labels, { timeout: 30_000 })
        .toEqual(
          expect.arrayContaining([
            secondLabel,
            "Ada: Wants your OK",
            `Open ${firstHost}`,
            `Open ${secondLabel}`,
            "Chat with Ada",
          ]),
        );
      await info.attach("tray with two companies", {
        body: JSON.stringify(trayState(session), null, 2),
        contentType: "application/json",
      });
    } else if (process.platform === "darwin") {
      const panel = await openTrayPanel(app);
      const row = panel.getByRole("button", { name: "Ada Wants your OK" });
      await expect(row).toBeVisible();
      await expect(panel.getByRole("button", { name: /^North Coffee localhost:/ })).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await panel.emulateMedia({ colorScheme });
        const found = await scanInPage(panel);
        expect(found, describeViolations(found)).toEqual([]);
      }
      await row.click();
      await expect(add.locator("body")).toHaveAttribute("data-opened", `/bots/${secondBotId}`);
      await expect.poll(() => trayPanelShown(app)).toBe(false);
      // Its page rests hidden for a while; the lists of windows below are the workspaces'.
      await (await app.browserWindow(panel)).evaluate((window) => window.destroy());
    } else {
      unreached(info, "tray-two-companies", "nothing reads the Windows tray's menu");
    }

    // The Window menu switches companies; the one picked comes in front of the menus.
    await expect
      .poll(() =>
        app.evaluate(({ Menu }) =>
          (Menu.getApplicationMenu()?.items ?? [])
            .flatMap((item) => item.submenu?.items ?? [])
            .filter((item) => typeof item.id === "string" && item.id.startsWith("company:"))
            .map((item) => `${item.label} ${item.accelerator ?? ""}`),
        ),
      )
      .toEqual([`${firstHost} CmdOrCtrl+1`, `${secondLabel} CmdOrCtrl+2`]);
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => storedCompanies(data).front).toBe(first);

    // A note from the company not in front names it.
    await app.evaluate(({ BrowserWindow }, origin) => {
      for (const window of BrowserWindow.getAllWindows())
        if (window.webContents.getURL().startsWith(`${origin}/`)) window.hide();
    }, second);
    await add.evaluate(
      (botId) => window.novogentDesktop?.notify({ botId, title: "Ada", body: "Report ready" }),
      secondBotId,
    );
    if (session.recording) {
      await expect
        .poll(() => session.notes().find((note) => note.body === "Report ready"))
        .toEqual({ summary: `Ada · ${secondLabel}`, body: "Report ready" });
    } else {
      unreached(info, "note-two-companies", "notes are recorded on Linux only");
    }

    // Every company page hears the companies, its own marked, with what waits in each.
    await expect
      .poll(async () =>
        JSON.parse((await add.locator("body").getAttribute("data-companies")) ?? "[]"),
      )
      .toEqual([
        {
          id: added.companies[0]?.id,
          label: firstHost,
          hue: expect.any(Number),
          colour: null,
          logo: null,
          waiting: expect.any(Number),
          current: false,
        },
        {
          id: secondId,
          label: secondName,
          hue: 40,
          colour: "#0ea5e9",
          logo: LOGO,
          waiting: 1,
          current: true,
        },
      ]);

    // The first company's switcher names it and counts what waits in the other; picking the other
    // shows it in the first one's place.
    const switcher = page.locator('[data-menu="company-switcher"]');
    await expect(switcher).toHaveAccessibleName(
      new RegExp(
        `^Workspace: ${firstHost} \\d+ Bots?(?: · \\d+ people)?\\. 1 Bot needs you in another workspace\\b`,
      ),
    );
    const [row, chats] = await Promise.all([
      switcher.boundingBox(),
      page.locator('[data-rail-link="chats"]').boundingBox(),
    ]);
    expect(
      row &&
        chats &&
        row.y >= 52 &&
        row.y + row.height < chats.y &&
        Math.abs(row.width - chats.width) < 1,
      "the switcher is the rail's company row, under the title bar and over Chats",
    ).toBe(true);
    await expect(switcher.locator("xpath=ancestor::nav[@data-rail]")).toHaveCount(1);
    await expect(switcher, "the row names the company").toContainText(firstHost);
    await switcher.click();
    const choice = (host: string) =>
      page.locator(`[data-account-card] button[data-company="${host}"]`);
    await expect(choice(firstHost)).toHaveAttribute("aria-current", "true");
    await expect(choice(secondName)).toHaveAccessibleName(`${secondName} 1 Bot needs you`);
    await expect(
      choice(secondName).locator("img[data-company-logo]"),
      "the other company's logo is its tile",
    ).toHaveAttribute("src", LOGO);
    await expect(choice(firstHost).locator("img[data-company-logo]")).toHaveCount(0);
    await choice(secondName).click();
    await expect.poll(() => shown(app)).toEqual(["first hidden", "second shown"]);
    await expect.poll(() => storedCompanies(data).front).toBe(second);
    const sizes = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.getSize().join("x")),
    );
    expect(new Set(sizes).size, "the second company took the first one's size").toBe(1);

    // The Window menu brings a window forward instead; Add workspace… in the switcher opens the
    // address page.
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => shown(app)).toEqual(["first shown", "second shown"]);
    await expect.poll(() => storedCompanies(data).front).toBe(first);

    // What the app keeps, which the Window menu lists, follows an order changed in the panel.
    const order = () => storedCompanies(data).companies.map((company) => company.server);
    await switcher.click();
    await page.locator('[data-account-card] [data-action="arrange-workspaces"]').click();
    const moved = page
      .locator("[data-account-card] li")
      .filter({ has: page.locator(`button[data-company="${secondName}"]`) });
    await moved.locator('[data-action="workspace-up"]').click();
    await expect.poll(order).toEqual([second, first]);
    await moved.locator('[data-action="workspace-down"]').click();
    await expect.poll(order).toEqual([first, second]);
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-account-card]")).toHaveCount(0);

    adding = app.waitForEvent("window");
    await switcher.click();
    await page.locator('[data-account-card] [data-action="add-company"]').click();
    const another = await adding;
    await another.waitForURL("novogent-shell://setup/**");
    await expect(another.getByRole("heading", { level: 1 })).toHaveText("Add a workspace");
    await another.keyboard.down("Escape");
    await expect.poll(() => another.isClosed(), { timeout: 30_000 }).toBe(true);

    // "Open in a new window" shows the other company in a window of its own beside this one instead
    // of in its place. Where it sits is the compositor's on Wayland, so the place is not checked.
    await app.evaluate(({ BrowserWindow }, origin) => {
      BrowserWindow.getAllWindows()
        .find((window) => window.webContents.getURL().startsWith(`${origin}/`))
        ?.close();
    }, second);
    await expect.poll(() => shown(app)).toEqual(["first shown", "second hidden"]);
    await switcher.click();
    const beside = page.locator(`[data-account-card] [data-company-window="${secondName}"]`);
    await expect(beside).toHaveAccessibleName(`Open ${secondName} in a new window`);
    await beside.click();
    await expect
      .poll(() => shown(app), { message: "both companies show, each in its own window" })
      .toEqual(["first shown", "second shown"]);
    // Hidden again, so its late focus cannot put it in front for the checks below.
    await app.evaluate(({ BrowserWindow }, origin) => {
      BrowserWindow.getAllWindows()
        .find((window) => window.webContents.getURL().startsWith(`${origin}/`))
        ?.close();
    }, second);
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => shown(app)).toEqual(["first shown", "second hidden"]);
    await expect.poll(() => storedCompanies(data).front).toBe(first);

    // The main frames stay black in both themes. A theme report from the second
    // company must leave the first page on System and the first menu in English.
    const english =
      process.platform === "darwin"
        ? ["Novogent Dev", "File", "Edit", "View", "Go", "Window"]
        : ["File", "Edit", "View", "Go", "Window", "Help"];
    const turkish =
      process.platform === "darwin"
        ? ["Novogent Dev", "Dosya", "Düzen", "Görünüm", "Git", "Pencere"]
        : ["Dosya", "Düzen", "Görünüm", "Git", "Pencere", "Yardım"];
    const systemDark = () =>
      page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
    const darkFirst = await systemDark();
    const systemTheme = await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource);
    await add.evaluate((dark) => {
      window.novogentDesktop?.setTheme(dark ? "light" : "dark");
      window.novogentDesktop?.setLanguage("tr");
    }, darkFirst);
    const grounds = () =>
      app.evaluate(
        ({ BrowserWindow, nativeTheme }, origins) => ({
          source: nativeTheme.themeSource,
          colours: BrowserWindow.getAllWindows()
            .filter((window) =>
              origins.some((origin) => window.webContents.getURL().startsWith(`${origin}/`)),
            )
            .map((window) => window.getBackgroundColor()),
        }),
        [first, second],
      );
    await expect
      .poll(async () => (await grounds()).colours, {
        message: "both company windows keep the frame's black ground",
      })
      .toEqual([FRAME, FRAME]);
    await expect(page.locator("html")).toHaveClass(
      new RegExp(`(^|\\s)${darkFirst ? "dark" : "light"}(\\s|$)`),
    );
    expect((await grounds()).source, "the app leaves the system's theme alone").toBe(systemTheme);
    expect(await systemDark(), "a company on System still follows the system").toBe(darkFirst);
    expect(await menuLabels(app), "the menus keep the company in front's language").toEqual(
      english,
    );
    await clickMenu(app, { company: secondLabel });
    await expect
      .poll(() => menuLabels(app), { message: "the second company in front brings its language" })
      .toEqual(turkish);
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => menuLabels(app)).toEqual(english);

    // After a restart the company in front shows and the other loads hidden, still counted.
    await app.close();
    shell = await launch(data, "en");
    const again = shell;
    await expect
      .poll(() => shown(again), { timeout: 60_000 })
      .toEqual(["first shown", "second hidden"]);
    if (session.recording)
      await expect
        .poll(() => trayState(session).labels, { timeout: 30_000 })
        .toEqual(expect.arrayContaining([secondLabel, "Ada: Wants your OK"]));

    // Remove takes the company in front out of the app: its window closes, its session is cleared
    // and its files are gone at the next start.
    await clickMenu(again, { company: secondLabel });
    await expect.poll(() => shown(again)).toEqual(["first shown", "second shown"]);
    expect(
      await again.evaluate(
        ({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById("remove-company")?.label,
      ),
    ).toBe(`Remove ${secondLabel} from the app`);
    await clickMenu(again, { id: "remove-company" });
    await expect.poll(() => shown(again)).toEqual(["first shown"]);
    expect(storedCompanies(data)).toEqual({
      companies: [{ id: expect.any(String), server: first }],
      front: first,
    });
    await again.close();
    shell = await launch(data, "en");
    await shell.firstWindow();
    expect(readdirSync(join(data, "Partitions"))).not.toContain(`company-${secondId}`);
  } finally {
    standIn.close();
  }
});
