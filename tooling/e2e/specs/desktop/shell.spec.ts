import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import {
  answerDesktopCode,
  createInvitationToken,
  newCredentials,
  rpc,
  signUp,
} from "../../src/account.ts";
import { expectWritten } from "../../src/chat.ts";
import { workingFolder } from "../../src/files.ts";
import { countLiveCalls } from "../../src/live-socket.ts";
import { expect, useDevelopmentBots } from "../../src/test.ts";
import { appDir, opened, serveCompanyManifest, signInDesktop } from "./launcher.ts";
import {
  FRAME,
  clickMenu,
  closedPort,
  deadControls,
  hideCompany,
  islandTop,
  leave,
  menuLabels,
  notAnswering,
  openWorkspace,
  resize,
  scratch,
  setTheme,
  shoot,
  storedCompanies,
  test,
  titleBar,
  userDataDir,
} from "./window.ts";

const fixtures = useDevelopmentBots();

// The desktop app's own window against the smoke stack's web app: the address page, the window
// keeping to the company's Novogent, the bridge to the page, and a company that does not answer.

let shell: ElectronApplication | null = null;

test("only the signed-in owner can pair a Hermes in the desktop window", async ({
  stack,
  owner,
  launch,
}) => {
  const people = (await owner.session()).cookies;
  // They only see the Bot. A second person to work with it would turn its shared memory off, which
  // the group chat below reads.
  const rights = { message: false, share: false, assign: false, manage: true };
  const seen = [{ botId: fixtures.ada, rights }];
  const invitation = await createInvitationToken(stack, people, "Desktop member", seen);
  const member = await signUp(stack, newCredentials("Desktop member"), invitation);
  for (const [cookies, admin] of [
    [people, true],
    [member, false],
  ] as const) {
    const app = await launch(
      userDataDir({ companies: [{ id: randomUUID(), server: stack.web }], language: "en" }),
      "en",
    );
    try {
      const page = await app.firstWindow();
      await signInDesktop(app, page, stack, cookies);
      await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
        timeout: 60_000,
      });
      await page.goto(new URL("/settings/server", stack.web).href);
      await expect(page.locator("#novogent-plugin")).toBeVisible({ timeout: 60_000 });
      if (admin) {
        await page.locator("#pair-machine").click();
        await page.locator("#machine-label").fill("Studio");
        await page.locator("#issue-machine-code").click();
        await expect(page.locator("#machine-code")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.locator("#machine-code")).toHaveCount(0);
      } else {
        await expect(page.locator("#hermes-machines")).toHaveCount(0);
      }
    } finally {
      await app.close();
    }
  }
});

test("the first run asks which Novogent, refuses what is not one, and opens it signed in", async ({
  stack,
  owner,
  configHome,
  launch,
}, info) => {
  const shellData = userDataDir();
  const autostartEntry = join(configHome, "autostart", "novogent-dev.desktop");
  const ownsAutostart = process.platform === "linux";
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  const address = page.locator("#address");
  const connect = page.locator("#connect");
  const error = page.getByRole("alert");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which Novogent?");
  await expect(address, "the field takes the keyboard at once").toBeFocused();
  const startup = page.getByRole("checkbox", { name: "Open Novogent when this computer starts" });
  if (process.platform === "darwin") {
    await expect(startup, "a development run on a Mac cannot open itself at login").toBeHidden();
  } else {
    await expect(startup, "the first run opens Novogent at login unless unchecked").toBeChecked();
    if (!ownsAutostart) await startup.uncheck();
  }
  await expect(connect, "nothing to connect to yet").toBeDisabled();
  await expect(
    page.evaluate(() => ({
      setup: Object.isFrozen(window.novogentSetup),
      app: "novogentDesktop" in window,
    })),
    "the address page gets its own bridge and not the app's",
  ).resolves.toEqual({ setup: true, app: false });
  await expect(
    titleBar(page),
    "the address page draws the title bar under the window's own buttons",
  ).resolves.toMatchObject({ visible: true, height: 52, dragged: "drag" });
  await shoot(shell, page, info, "address-first", "en");
  await setTheme(shell, "dark");
  await page.waitForTimeout(500);
  await info.attach("native theme", {
    body: JSON.stringify({
      shouldUseDarkColors: await shell.evaluate(
        ({ nativeTheme }) => nativeTheme.shouldUseDarkColors,
      ),
      pageDark: await page.evaluate(
        () => window.matchMedia("(prefers-color-scheme: dark)").matches,
      ),
    }),
    contentType: "application/json",
  });
  await setTheme(shell, "light");

  const attempt = async (typed: string, expected: RegExp) => {
    await address.fill(typed);
    await expect(connect).toBeEnabled();
    await address.press("Enter");
    await expect(error).toHaveText(expected, { timeout: 30_000 });
    await expect(address).toHaveAttribute("aria-invalid", "true");
  };
  await attempt("not an address", /^Enter a web address such as novogent\.example\.com\.$/);
  await shoot(shell, page, info, "address-error", "en");
  await attempt("http://203.0.113.9", /Use the https address/);
  await attempt(`127.0.0.1:${await closedPort()}`, /Nothing answers at 127\.0\.0\.1/);
  await attempt(stack.server, /answers, but it is not Novogent/);

  await address.fill(stack.web);
  await address.press("Enter");
  await page.waitForURL(`${stack.web}/login`, { timeout: 60_000 });
  if (ownsAutostart) {
    const entry = readFileSync(autostartEntry, "utf8");
    expect(entry, "connected, the first run's answer opens this run at login").toContain(
      `" "${appDir}"`,
    );
    expect(entry).toContain("X-GNOME-Autostart-enabled=true");
  }
  // Signed out too, the window's ground is the frame's black under either theme the page shows.
  const app = shell;
  const ground = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getBackgroundColor());
  for (const theme of ["light", "dark"]) {
    await page.evaluate((next) => localStorage.setItem("novogent-theme", next), theme);
    await page.reload();
    expect(await ground(), `the frame's black under the ${theme} page`).toBe(FRAME);
  }
  await page.evaluate(() => localStorage.removeItem("novogent-theme"));
  await page.reload();
  expect(
    await page.evaluate(() => getComputedStyle(document.body).backgroundSize),
    "the page's top row is the title bar's colour from its first paint, under the buttons",
  ).toBe("100% 52px");

  // Signed out, the window signs in through the person's browser, where passkeys work: the
  // bridge opens the approval page there, and the window signs in once it is approved.
  await expect(page.locator('button[name="passkey"]')).toHaveCount(0);
  await page.locator('button[name="browser"]').click();
  await expect(page.locator("#desktop-code")).toBeVisible({ timeout: 30_000 });
  await shoot(shell, page, info, "sign-in-waiting", "en");
  const launched = shell;
  await expect.poll(async () => (await opened(launched)).length).toBe(1);
  const [approval = ""] = await opened(launched);
  const approvalUrl = new URL(approval);
  expect(approvalUrl.origin, "the company's Novogent, in the browser").toBe(
    new URL(stack.web).origin,
  );
  expect(approvalUrl.pathname).toBe("/device");
  const userCode = approvalUrl.searchParams.get("user_code") ?? "";
  expect(userCode).toMatch(/^[A-Z0-9]{8}$/);
  await answerDesktopCode(stack, (await owner.session()).cookies, userCode, true);
  await expect(
    page.locator(`a[href="/bots/${fixtures.ada}"]`).first(),
    "signed in, the roster",
  ).toBeVisible({
    timeout: 60_000,
  });

  const bridge = await page.evaluate(() => {
    const desktop = window.novogentDesktop;
    return {
      frozen: Boolean(desktop && Object.isFrozen(desktop)),
      platform: desktop?.platform,
      setup: "novogentSetup" in window,
      functions: desktop
        ? [
            "setAttention",
            "notify",
            "setLanguage",
            "setTheme",
            "openInBrowser",
            "showMenu",
            "onOpen",
          ].every((name) => typeof desktop[name as keyof typeof desktop] === "function")
        : false,
    };
  });
  expect(bridge).toEqual({
    frozen: true,
    platform:
      process.platform === "darwin" ? "mac" : process.platform === "win32" ? "windows" : "linux",
    setup: false,
    functions: true,
  });
  expect(storedCompanies(shellData), "the company is remembered, in front").toEqual({
    companies: [{ id: expect.any(String), server: new URL(stack.web).origin }],
    front: new URL(stack.web).origin,
  });

  // The window draws no system title bar: the wide frame's top row is the title bar, a narrow
  // window gets a strip, and Windows and Linux open the application menu from its button.
  await expect
    .poll(() => titleBar(page), { message: "the wide frame's top row is the title bar" })
    .toMatchObject({
      visible: true,
      height: 52,
      mode: "frame",
      dragged: "drag",
      rowsReach: true,
      controlsKeepClear: true,
      controlsClick: true,
    });
  // With the buttons at the start, the frame over the island, the list's head and the home's
  // blank top are the title bar too; with them at the end the row over the island is.
  const { leading } = await islandTop(page);
  await expect
    .poll(() => islandTop(page), { message: "the island's top rows follow the window's buttons" })
    .toMatchObject(
      leading ? { frame: true, rows: 3, dragged: true, controlsClick: true } : { frame: false },
    );
  // With the side columns hidden the row is a strip over the island, whose button brings them back.
  const columns = page.locator('[data-fold="columns"]');
  expect(await deadControls(page)).toEqual([]);
  await columns.click();
  await expect(page.locator("#page-rail")).toHaveCount(0);
  expect(await deadControls(page), "the strip's buttons keep their clicks").toEqual([]);
  expect(await titleBar(page)).toMatchObject({ dragged: "drag", controlsKeepClear: true });
  await columns.click();
  await expect(page.locator("#page-rail")).toBeVisible();
  // Small text shrinks the page's rem but not the window's buttons: the row keeps their height.
  await page.evaluate(() => localStorage.setItem("novogent-text-size", "small"));
  await page.reload();
  const company = page.locator('[data-menu="company-switcher"]');
  await expect(company).toBeVisible({ timeout: 60_000 });
  await expect
    .poll(() => titleBar(page), { message: "small text keeps the title bar's height" })
    .toMatchObject({ height: 52, rowsReach: true });
  expect(
    (await company.boundingBox())?.y,
    "the company starts under the window's buttons",
  ).toBeGreaterThanOrEqual(52);
  await page.evaluate(() => localStorage.removeItem("novogent-text-size"));
  await page.reload();
  await expect(company).toBeVisible({ timeout: 60_000 });
  if (process.platform !== "darwin") {
    await app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu();
      if (!menu) throw new Error("The app has no application menu.");
      menu.popup = (options) => {
        Object.assign(globalThis, { novogentMenuAt: { x: options?.x, y: options?.y } });
      };
    });
    const button = page.locator("[data-window-menu]");
    await button.click();
    const box = await button.boundingBox();
    if (!box) throw new Error("The menu button has no box.");
    await expect
      .poll(() => app.evaluate(() => (globalThis as { novogentMenuAt?: unknown }).novogentMenuAt), {
        message: "the menu button opens the application menu under it",
      })
      .toEqual({ x: Math.round(box.x), y: Math.round(box.y + box.height) });
  }
  await resize(app, page, 390);
  await expect
    .poll(() => titleBar(page), { message: "a narrow window gets the strip" })
    .toMatchObject({ mode: "strip", height: 52, dragged: "drag", controlsKeepClear: true });
  await resize(app, page, 1280);

  const labels = await menuLabels(shell);
  expect(labels).toEqual(
    process.platform === "darwin"
      ? ["Novogent Dev", "File", "Edit", "View", "Go", "Window"]
      : ["File", "Edit", "View", "Go", "Window", "Help"],
  );
  await shoot(shell, page, info, "app-roster", "en", { scan: false, widths: [1280] });

  // The desktop window uses the same personal menu as the browser.
  await company.click();
  const account = page.locator("[data-account-card]");
  // The menu's module comes with its first press, over the same six connections that the page's
  // first reads hold while the development Hermes still loads its profiles.
  await expect(account.locator('[data-action="add-company"]')).toBeVisible({ timeout: 60_000 });
  await expect(account.locator("[data-company]")).toHaveCount(0);
  await account.locator('[data-account="profile"]').click();
  const editMenu = page.locator("#edit-menu");
  const waitingLink = page.locator('[data-rail-link="/waiting"]');
  await expect(waitingLink).toBeVisible();
  await editMenu.click();
  await page.locator('[data-menu-item="waiting"] [data-action="menu-hide"]').click();
  await page.locator('[data-action="menu-save"]').click();
  await expect(waitingLink).toHaveCount(0);
  await editMenu.click();
  await page.locator('[data-action="menu-reset"]').click();
  await expect(waitingLink).toBeVisible();
  await openWorkspace(page);
  await expect(page.locator("main a#company-policy")).toBeVisible();

  // The Server settings page in the desktop window reads Novogent's Hermes plugin through the server.
  await page.goto(new URL("/settings/server", stack.web).href);
  await expect(page.locator("#novogent-plugin [data-plugin-version]")).toHaveText(
    /^\d+\.\d+\.\d+$/,
    {
      timeout: 60_000,
    },
  );

  // Settings turn opening at login off and on again, on this computer only.
  if (ownsAutostart) {
    await page.goto(new URL("/settings/about", stack.web).href);
    const openAtLogin = page.getByRole("switch", { name: "Open when this computer starts" });
    await expect(openAtLogin).toHaveAttribute("aria-checked", "true", { timeout: 60_000 });
    await openAtLogin.click();
    await expect(openAtLogin).toHaveAttribute("aria-checked", "false");
    expect(existsSync(autostartEntry), "off takes the entry away").toBe(false);
    await openAtLogin.click();
    await expect(openAtLogin).toHaveAttribute("aria-checked", "true");
    expect(existsSync(autostartEntry), "on writes it again").toBe(true);
  }
});

test("the window keeps to the company's Novogent and sends other links to the browser", async ({
  stack,
  launch,
  shellData,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
  await expect(
    page.locator(`a[href="/bots/${fixtures.ada}"]`).first(),
    "opened without asking again",
  ).toBeVisible({
    timeout: 60_000,
  });

  // A script alone opens nothing outside the window: each needs a press of the person's.
  for (const what of [
    { open: "https://example.com/unpressed" },
    { go: "https://example.com/unpressed" },
    { browse: "/device" },
    { open: "" },
  ])
    expect(await leave(page, what, { press: false }), "no window opens").toBe(false);
  await page.waitForTimeout(500);
  expect(await opened(shell), "nothing reaches the browser unpressed").toEqual([]);

  const link = { open: "https://example.com/novogent-e2e" };
  expect(await leave(page, link, { press: true })).toBe(false);
  expect(await leave(page, { open: "file:///etc/hostname" }, { press: true })).toBe(false);
  await leave(page, { go: "https://example.com/elsewhere" }, { press: true });
  await page.waitForTimeout(500);
  expect(new URL(page.url()).origin, "the window stays on the company's Novogent").toBe(
    new URL(stack.web).origin,
  );
  // The bridge opens only pages of the company's Novogent in the browser.
  for (const path of ["//example.com/evil", "https://example.com/evil", "/device"])
    await leave(page, { browse: path }, { press: true });
  await page.waitForTimeout(500);
  expect(await opened(shell)).toEqual([
    "https://example.com/novogent-e2e",
    "https://example.com/elsewhere",
    `${new URL(stack.web).origin}/device`,
  ]);

  // A connection's sign-in tab: an empty window the page moves to the sign-in, without the bridge.
  const signIn = shell.waitForEvent("window");
  expect(await leave(page, { open: "" }, { press: true })).toBe(true);
  const child = await signIn;
  const titles = () =>
    shell?.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.getTitle()),
    );
  await expect
    .poll(titles, { message: "until it has an address, it says whose window it is" })
    .toContain(new URL(stack.web).host);
  expect(await child.evaluate(() => "novogentDesktop" in window || "novogentSetup" in window)).toBe(
    false,
  );
  await child.close();

  expect(
    await page.evaluate(async () => ({
      notifications: Notification.permission,
      geolocation: (await navigator.permissions.query({ name: "geolocation" })).state,
    })),
    "the company's Novogent may notify; nothing else is granted",
  ).toEqual({ notifications: "granted", geolocation: expect.not.stringMatching(/^granted$/) });

  await shell.evaluate(
    ({ app }, link) => app.emit("second-instance", {}, ["novogent", link], "/"),
    `novogent://bots/${fixtures.ada}`,
  );
  await page.waitForURL(`${stack.web}/bots/${fixtures.ada}`, { timeout: 30_000 });

  // A connect link adds a company: the address page in a window of its own, the field filled.
  const adding = shell.waitForEvent("window");
  await shell.evaluate(
    ({ app }, link) => app.emit("second-instance", {}, ["novogent", link], "/"),
    "novogent://connect?server=novogent.example.com",
  );
  const add = await adding;
  await add.waitForURL("novogent-shell://setup/**");
  await expect(add.getByRole("heading", { level: 1 })).toHaveText("Add a workspace");
  await expect(add.locator("#address"), "the link fills the field").toHaveValue(
    "novogent.example.com",
  );
  // The window closes on the key's press, before a key-up could reach it.
  await add.keyboard.down("Escape");
  await expect.poll(() => add.isClosed(), { message: "Back closes the page" }).toBe(true);
  expect(new URL(page.url()).origin, "the company's window stays where it was").toBe(
    new URL(stack.web).origin,
  );
});

test("an app beside the chat that keeps asking for windows gets none, and a link pressed in the chat opens alone", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const name = `desktop-windows-${tag}`;
  const file = `apps/${name}.html`;
  const link = `https://example.com/pressed-${tag}`;
  const about = { name, title: "Asks for windows" };
  mkdirSync(join(workingFolder(), "apps"), { recursive: true });
  writeFileSync(
    join(workingFolder(), file),
    `<!doctype html><html><head><meta charset="utf-8"><title>Asks for windows</title>
<script type="application/json" id="novogent-app">${JSON.stringify(about)}</script></head>
<body><p id="tries">0</p><script>
let tries = 0;
setInterval(() => {
  window.open("https://example.com/from-the-app");
  document.getElementById("tries").textContent = String((tries += 1));
}, 50);
</script></body></html>`,
  );
  try {
    await rpc(stack, "apps/publish", { page: file }, cookies);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await resize(shell, page, 1280);
    await page.goto(new URL(`/bots/${fixtures.ada}`, stack.web).href);
    const composer = page.locator("#composer");
    await expect(composer).toBeVisible({ timeout: 60_000 });
    const log = page.getByRole("log");
    await composer.fill(`Read [the guide](${link})`);
    await composer.press("Enter");
    const guide = log
      .locator("article")
      .filter({ hasText: "Fake reply: Read" })
      .locator(`a[href="${link}"]`);
    await expect(guide).toBeVisible({ timeout: 90_000 });
    await composer.fill(`Show it [[scenario: page /apps/${name}]]`);
    await composer.press("Enter");
    await log.locator(`a[data-page-card][href="/apps/${name}"]`).last().click({ timeout: 60_000 });
    const tries = page
      .locator(`[data-panel-app="${name}"] [data-app-frame="${name}"] iframe`)
      .contentFrame()
      .locator("#tries");
    await expect(tries).not.toHaveText("0", { timeout: 60_000 });
    const at = page.url();

    // Every key is a press in the page, and the frame asks between them; none is the frame's.
    const before = Number(await tries.textContent());
    await composer.pressSequentially("Typed while the app asks", { delay: 40 });
    await guide.click();
    await expect.poll(() => opened(shell as ElectronApplication)).toContain(link);
    await page.waitForTimeout(1_000);
    expect(Number(await tries.textContent()), "the app went on asking").toBeGreaterThan(before);
    expect(await opened(shell), "only the link the person pressed opens").toEqual([link]);
    expect(page.url(), "the window stays on the chat").toBe(at);
    await expectWritten(composer, "Typed while the app asks");
    await composer.fill("");
  } finally {
    await rpc(stack, "apps/remove", { name }, cookies).catch(() => undefined);
    rmSync(join(workingFolder(), file), { force: true });
  }
});

test("a reply goes on while the window is offline or hidden, and shows once when it is back", async ({
  stack,
  owner,
  launch,
  shellData,
}) => {
  const cookies = (await owner.session()).cookies;
  // A turn left running by an earlier spec would answer for this message.
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  const subscriptions = countLiveCalls(page, "bots.events");
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(new URL(`/bots/${fixtures.ada}`, page.url()).href);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const message = `Desktop reconnect ${Math.random().toString(36).slice(2, 10)} [[scenario: long]]`;
  await composer.fill(message);
  await composer.press("Enter");
  const log = page.getByRole("log");
  const live = log.locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });

  // The connection drops and comes back while the reply is written.
  const offline = page.locator("#chat-dock > [role=status]");
  await page.context().setOffline(true);
  await expect(offline).toBeVisible({ timeout: 30_000 });
  await page.context().setOffline(false);
  await expect(offline).toBeHidden({ timeout: 10_000 });
  await expect(live, "the reply still being written comes back live").toHaveCount(1);

  await page.evaluate(() => {
    if (!window.novogentDesktop) throw new Error("Missing desktop bridge");
    window.novogentDesktop.onWake((event) => {
      if (event.reason === "shown") document.body.dataset.wakeAfter = String(event.awayMs);
    });
  });
  const reopen = await hideCompany(shell, page);
  await page.waitForTimeout(16_000);
  const beforeShow = subscriptions();
  expect(beforeShow).toBeGreaterThan(0);
  await reopen();
  await expect
    .poll(() => page.evaluate(() => Number(document.body.dataset.wakeAfter ?? 0)))
    .toBeGreaterThanOrEqual(15000);
  await expect.poll(subscriptions, { timeout: 10_000 }).toBeGreaterThan(beforeShow);
  await expect(live).toHaveCount(0, { timeout: 120_000 });
  await expect(log.getByText(message, { exact: true })).toHaveCount(1);
  const after = (needle: string) =>
    log.evaluate(
      (element, [mark, text]) => {
        const all = element.textContent ?? "";
        const from = all.indexOf(mark);
        return from < 0 ? -1 : all.slice(from).split(text).length - 1;
      },
      [message, needle] as const,
    );
  await expect.poll(() => after("That is the end of the long reply."), { timeout: 30_000 }).toBe(1);
  await expect.poll(() => after("A long reply")).toBe(1);
});

test("a chat exports from the window as a file named after it", async ({ launch, shellData }) => {
  const app = await launch(shellData, "en");
  shell = app;
  const page = await app.firstWindow();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(new URL(`/bots/${fixtures.ada}`, page.url()).href);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const words = `Desktop export ${randomUUID().slice(0, 8)}`;
  await composer.fill(words);
  await composer.press("Enter");
  await expect(page.getByRole("log")).toContainText(`Fake reply: ${words}`, { timeout: 60_000 });
  // The window hands the file to Electron's download, which asks the person where to save it; the
  // test answers in the main process, as the save dialog would.
  const saved = join(mkdtempSync(join(tmpdir(), "novogent-export-")), "export.md");
  scratch.push(dirname(saved));
  await app.evaluate(({ BrowserWindow }, target) => {
    BrowserWindow.getAllWindows()[0]?.webContents.session.once("will-download", (_event, item) => {
      const record = (state: string) =>
        Object.assign(globalThis, { novogentDownload: { name: item.getFilename(), state } });
      record("started");
      item.setSavePath(target);
      item.once("done", (_done, state) => record(state));
    });
  }, saved);
  await page.locator("#chat-menu").click();
  await page.locator('[data-item="export"]').click();
  await page.locator('[data-export="save"]').click();
  const download = () =>
    app.evaluate(
      () =>
        (globalThis as { novogentDownload?: { name: string; state: string } }).novogentDownload ??
        null,
    );
  await expect.poll(download, { timeout: 30_000 }).toMatchObject({ state: "completed" });
  expect((await download())?.name).toMatch(/^.+ - .+\.md$/);
  expect(readFileSync(saved, "utf8")).toContain(words);
});

test("the address page in Turkish, and an unanswered Novogent", async ({ launch }, info) => {
  // On macOS Electron reads the user's preferred languages independently of LANG.
  const data =
    process.platform === "darwin" ? userDataDir({ companies: [], language: "tr" }) : userDataDir();
  shell = await launch(data, "tr");
  const page = await shell.firstWindow();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hangi Novogent?");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  expect(await menuLabels(shell)).toEqual(
    process.platform === "darwin"
      ? ["Novogent Dev", "Dosya", "Düzen", "Görünüm", "Git", "Pencere"]
      : ["Dosya", "Düzen", "Görünüm", "Git", "Pencere", "Yardım"],
  );
  await shoot(shell, page, info, "address-first", "tr");
  await shell.close();

  for (const language of ["en", "tr"] as const) {
    const offlineServer = `http://127.0.0.1:${await closedPort()}`;
    shell = await launch(
      userDataDir({ companies: [{ id: randomUUID(), server: offlineServer }], language }),
      language,
    );
    const offline = await shell.firstWindow();
    await notAnswering(offline);
    await expect(offline.getByRole("heading", { level: 1 })).toHaveText(
      language === "en" ? "Novogent does not answer" : "Novogent cevap vermiyor",
    );
    await expect(offline.locator("#retry")).toBeFocused();
    await shoot(shell, offline, info, "address-offline", language);
    await offline.locator("#another").click();
    await expect(offline.locator("#address")).toBeFocused();
    await expect(offline.locator("#back"), "the way back to the chosen address").toBeVisible();
    if (language === "tr") {
      const adding = shell.waitForEvent("window");
      await clickMenu(shell, { id: "add-company" });
      const add = await adding;
      await add.waitForURL("novogent-shell://setup/**");
      await expect(add.getByRole("heading", { level: 1 })).toHaveText("Çalışma alanı ekle");
      await expect(add.locator("#back")).toHaveAccessibleName(
        `${new URL(offlineServer).host} adresine dön`,
      );
      await expect(
        add.locator("#workspaces-list button"),
        "the app's workspaces are offered beside the new address",
      ).toHaveCount(1);
      await shoot(shell, add, info, "address-add", "tr");
    }
    await shell.close();
  }
  shell = null;
});

test("adding a workspace offers a new one on this computer once the app has its Novogent", async ({
  launch,
}, info) => {
  const standIn = createHttpServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end("<!doctype html><title>Local</title><h1>Local</h1>");
  });
  await new Promise<void>((done) => standIn.listen(0, done));
  const address = standIn.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const server = `http://localhost:${address.port}`;
  const home = userDataDir();
  mkdirSync(join(home, "current"));
  const now = new Date().toISOString();
  writeFileSync(
    join(home, "install.json"),
    JSON.stringify({
      schema: 1,
      version: "0.0.1",
      language: "tr",
      port: address.port,
      workspace: join(home, "workspace"),
      hermes: {
        mode: "separate",
        bin: "hermes",
        agentDir: home,
        home: join(home, "hermes"),
        lockDir: null,
        version: null,
      },
      node: { source: "system", folder: dirname(process.execPath), version: process.version },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: now,
      updatedAt: now,
    }),
  );
  const addPage = async (app: ElectronApplication) => {
    const adding = app.waitForEvent("window");
    await clickMenu(app, { id: "add-company" });
    const add = await adding;
    await add.waitForURL("novogent-shell://setup/**");
    return add;
  };
  try {
    const other = { id: randomUUID(), server: `http://127.0.0.1:${address.port}` };
    shell = await launch(userDataDir({ companies: [other], language: "tr" }), "tr", [], home);
    await shell.firstWindow();
    let add = await addPage(shell);
    await expect(add.locator("#here-button")).toHaveText("Bu bilgisayardaki Novogent’i aç");
    await shell.close();

    const local = { id: randomUUID(), server, local: true };
    shell = await launch(userDataDir({ companies: [local], language: "tr" }), "tr", [], home);
    const page = await shell.firstWindow();
    await page.waitForURL(`${server}/`);
    add = await addPage(shell);
    await expect(add.locator("#here-button")).toHaveText("Çalışma alanı oluştur");
    await shoot(shell, add, info, "address-add-create", "tr");
    await add.locator("#here-button").click();
    await page.waitForURL(`${server}/welcome/workspace`);
    await expect.poll(() => add.isClosed()).toBe(true);
    await shell.close();
  } finally {
    shell = null;
    standIn.close();
  }
});

test("a company whose tunnel answers an error while its server starts opens by itself once it answers", async ({
  launch,
}) => {
  // A stand-in for a tunnel or proxy: an empty 502 while the server behind it is down, then a
  // Novogent, as under `pnpm dev` when the window opens before the web app's server is up.
  let up = false;
  const tunnel = createHttpServer((request, response) => {
    if (!up) {
      response.writeHead(502).end();
      return;
    }
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html" });
    response.end('<!doctype html><title>Novogent</title><p id="up">up</p>');
  });
  await new Promise<void>((done) => tunnel.listen(0, "127.0.0.1", done));
  try {
    const address = tunnel.address();
    if (address === null || typeof address === "string") throw new Error("No port");
    const server = `http://127.0.0.1:${address.port}`;
    shell = await launch(
      userDataDir({ companies: [{ id: randomUUID(), server }], language: "en" }),
      "en",
    );
    const page = await shell.firstWindow();
    await notAnswering(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Novogent does not answer");
    up = true;
    await page.waitForURL(`${server}/`, { timeout: 30_000 });
    await expect(page.locator("#up")).toHaveText("up");
  } finally {
    tunnel.close();
  }
});

test("a company whose page loads from its service worker while its server is down shows as not answering", async ({
  launch,
}) => {
  // The web app's worker answers a navigation from its cache, so the load itself never fails.
  const worker = `self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("shell").then((cache) => cache.add("/")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") event.respondWith(caches.match("/"));
});`;
  const company = createHttpServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    if (request.url === "/sw.js") {
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(worker);
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end(`<!doctype html><title>Novogent</title><p id="up">up</p><script>
navigator.serviceWorker.register("/sw.js");
navigator.serviceWorker.ready.then(() => { document.body.dataset.kept = "true"; });
</script>`);
  });
  await new Promise<void>((done) => company.listen(0, "127.0.0.1", done));
  const address = company.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const server = `http://127.0.0.1:${address.port}`;
  const data = userDataDir({ companies: [{ id: randomUUID(), server }], language: "en" });
  try {
    shell = await launch(data, "en");
    const up = await shell.firstWindow();
    await expect(up.locator("body")).toHaveAttribute("data-kept", "true", { timeout: 30_000 });
    await shell.close();
  } finally {
    company.closeAllConnections();
    await new Promise<void>((done) => company.close(() => done()));
  }
  shell = await launch(data, "en");
  const page = await shell.firstWindow();
  await notAnswering(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Novogent does not answer");
});
