import type { ElectronApplication } from "@playwright/test";

import { Refused, createBot, rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { choose } from "../../src/controls.ts";
import { expect, useDevelopmentBots } from "../../src/test.ts";
import { menuLabels, openWorkspace, resize, shoot, test, trayState } from "./window.ts";

const fixtures = useDevelopmentBots();

// What the desktop app tells outside its window: the tray, the badge, the native notes and their
// buttons, and quick chat. Only a recording session (session.ts) reads the tray and the notes.

let shell: ElectronApplication | null = null;

test("what waits for the person reaches the tray, the badge, a native note and quick chat", async ({
  stack,
  owner,
  desktop: session,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const { nameOf: named, main: mainId } = fixtures;

  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });

  // A question from bora: its face in the window within 2 s, what its face's panel says, then the
  // count, the tray and the badge.
  const face = page.locator(`[data-face-peek="${fixtures.bora}"]`).filter({ visible: true });
  const faceState = face.locator(".ng-face");
  await expect(faceState).not.toHaveAttribute("data-state", /thinking|working|waiting/, {
    timeout: 90_000,
  });
  const sent = Date.now();
  await rpc(stack, "bots/send", { botId: fixtures.bora, text: "[[scenario: question]]" }, cookies);
  try {
    await expect(faceState).toHaveAttribute("data-state", /thinking|working|waiting/, {
      timeout: 2_000,
    });
    info.annotations.push({
      type: "face",
      description: `bora's face in the desktop window changed ${Date.now() - sent} ms after the send`,
    });
    await expect(faceState).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
    await face.click();
    await expect(
      page.locator(`[data-now="${fixtures.bora}"] a[href="/bots/${fixtures.bora}"]`),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(`[data-now="${fixtures.bora}"]`)).toHaveCount(0);
    await expect
      .poll(() => shell?.evaluate(({ app }) => app.getBadgeCount()), { timeout: 60_000 })
      .toBeGreaterThanOrEqual(1);
    if (session.recording) {
      await expect
        .poll(
          () =>
            trayState(session).labels.some((label) =>
              label.startsWith(`${named(fixtures.bora)}: `),
            ),
          {
            timeout: 30_000,
          },
        )
        .toBe(true);
      const tray = trayState(session);
      expect(tray.tooltip).toMatch(/Bots? needs? you/);
      expect(tray.labels).toEqual(
        expect.arrayContaining(["Open Novogent", `Chat with ${named(mainId)}`, "Quit Novogent"]),
      );
      await info.attach("tray", {
        body: JSON.stringify(tray, null, 2),
        contentType: "application/json",
      });
    } else {
      unreached(
        info,
        "tray-contents",
        "the tray is read over D-Bus on a Linux recording session only",
      );
    }
  } finally {
    await rpc(stack, "bots/stop", { botId: fixtures.bora }, cookies).catch(() => undefined);
  }

  // Quick chat, through its menu item (the global shortcut's own key press needs a real desktop).
  const pressQuickChat = () =>
    shell!.evaluate(({ Menu }) =>
      Menu.getApplicationMenu()?.getMenuItemById("quick-chat")?.click(),
    );
  const before = page.url();
  const [quick] = await Promise.all([shell.waitForEvent("window"), pressQuickChat()]);
  await quick.waitForURL(`${stack.web}/bots/${mainId}`, { timeout: 30_000 });
  await expect(
    quick.locator("#composer"),
    "the cursor waits in the main Bot's composer",
  ).toBeFocused({
    timeout: 30_000,
  });
  expect(page.url(), "the company's window stays where it was").toBe(before);
  const quickWindow = await shell.browserWindow(quick);
  const quickState = () =>
    quickWindow.evaluate((window) => ({ on: window.isVisible(), top: window.isAlwaysOnTop() }));
  expect(await quickState()).toEqual({ on: true, top: true });
  await quick.locator("[data-aside-on-top]").click();
  await expect.poll(quickState).toEqual({ on: true, top: false });
  await quick.locator("#composer").press("Escape");
  await expect.poll(async () => (await quickState()).on, "Escape puts it away").toBe(false);
  await pressQuickChat();
  await expect.poll(async () => (await quickState()).on).toBe(true);

  // One chat turn typed there: the fake model's reply streams into its log.
  const typed = `Desktop turn ${Date.now().toString(36)}`;
  await quick.locator("#composer").fill(typed);
  await quick.locator("#composer").press("Enter");
  await expect(
    quick
      .getByRole("log")
      .locator("article")
      .filter({ hasText: `Fake reply: ${typed}` }),
  ).toBeVisible({ timeout: 90_000 });

  // Its title bar takes the chat to the company's window.
  await quick.locator("[data-aside-to-main]").click();
  await page.waitForURL(`${stack.web}/bots/${mainId}`, { timeout: 30_000 });
  await expect.poll(async () => (await quickState()).on).toBe(false);
  const chatLog = page.getByRole("log");
  await expect(chatLog.locator("article").filter({ hasText: `Fake reply: ${typed}` })).toBeVisible({
    timeout: 90_000,
  });
  await expect(chatLog.locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });

  // The chat's menu opens it once in a window of its own, beside the company's.
  const ownWindow = async () => {
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="own-window"]').click();
  };
  const [own] = await Promise.all([shell.waitForEvent("window"), ownWindow()]);
  await expect(own.locator("#composer")).toBeVisible({ timeout: 30_000 });
  expect(new URL(own.url()).pathname).toBe(`/bots/${mainId}`);
  const count = shell.windows().length;
  await ownWindow();
  await expect(page.locator('[data-item="own-window"]')).toHaveCount(0);
  expect(shell.windows(), "a chat that has its window comes forward").toHaveLength(count);
  await (await shell.browserWindow(own)).evaluate((window) => window.close());
  await expect.poll(() => shell!.windows().length).toBe(count - 1);
  const mainWindow = await shell.browserWindow(page);
  await mainWindow.evaluate((window) => window.focus());

  // A reply while the window is away: a native note with the Bot's name and its reply.
  if (session.recording)
    expect(session.notes(), "no note while the window is in front, nor for what was there").toEqual(
      [],
    );
  await mainWindow.evaluate((window) => window.hide());
  const tag = `Desktop note ${Date.now().toString(36)}`;
  await rpc(stack, "bots/send", { botId: fixtures.ada, text: tag }, cookies);
  if (session.recording) {
    await expect
      .poll(() => session.notes().find((note) => note.body.includes(tag)), { timeout: 90_000 })
      .toMatchObject({ summary: named(fixtures.ada) });
    expect(
      session.notes(),
      "one note, for the new reply only: none for the reply the window showed",
    ).toEqual([{ summary: named(fixtures.ada), body: expect.stringContaining(tag) }]);
    await info.attach("notes", {
      body: JSON.stringify(session.notes(), null, 2),
      contentType: "application/json",
    });
  } else {
    unreached(
      info,
      "native-note",
      "notes are read from the notification service on a Linux recording session only",
    );
  }
  await mainWindow.evaluate((window) => window.show());

  // The page's language reaches the menus.
  await page.evaluate(() => window.novogentDesktop?.setLanguage("tr"));
  await expect.poll(() => menuLabels(shell as ElectronApplication)).toContain("Düzen");
  await page.evaluate(() => window.novogentDesktop?.setLanguage("en"));
  await expect.poll(() => menuLabels(shell as ElectronApplication)).toContain("Edit");

  unreached(info, "note-click", "the stand-in notification service does not send a click back");
  unreached(info, "global-shortcut-key", "a global key press needs the desktop's shortcut portal");
});

test("the person's notification choices shape the desktop notes: hidden text, a Bot turned off, quiet hours", async ({
  stack,
  owner,
  desktop: session,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  await rpc(stack, "bots/stop", { botId: fixtures.bora }, cookies);
  const adaName = fixtures.nameOf(fixtures.ada);
  shell = await launch(shellData, "en");
  const app = shell;
  const page = await app.firstWindow();
  const hide = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());
  const show = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
  const settled = async (botId: string) => {
    const face = page.locator(`[data-face-peek="${botId}"]`).filter({ visible: true });
    await expect(face.locator(".ng-face")).not.toHaveAttribute(
      "data-state",
      /thinking|working|waiting/,
      { timeout: 90_000 },
    );
  };
  try {
    // The desktop app never signs up for Web Push, yet its settings offer the choices, which its
    // own notes follow.
    await page.goto(new URL("/settings/notifications", page.url()).href);
    await expect(page.locator("#notifications-unavailable")).toHaveAttribute(
      "data-reason",
      "desktop",
      { timeout: 60_000 },
    );
    const hideSwitch = page.locator("#notifications-hide").getByRole("switch");
    await expect(hideSwitch).toHaveAttribute("aria-checked", "false");
    await hideSwitch.click();
    await expect(hideSwitch).toHaveAttribute("aria-checked", "true");
    // Which Bots notify the person is a page of its own under Settings.
    await page.locator("#notifications-bots").click();
    const boraLevel = page.locator(`[id="notifications-level-${fixtures.bora}"]`);
    await choose(page, boraLevel, "off");
    await expect(boraLevel).toHaveAttribute("data-value", "off");
    await shoot(app, page, info, "notification-choices", "en", { widths: [1280] });

    // What the page asks the shell to show, read beside the shell's own listener on that channel.
    await app.evaluate(({ ipcMain }) => {
      const sent: unknown[] = [];
      Object.assign(globalThis, { novogentSent: sent });
      ipcMain.on("novogent:notify", (_event, note: unknown) => sent.push(note));
    });
    const sentNotes = async () => {
      const sent = await app.evaluate(
        () => (globalThis as { novogentSent?: unknown[] }).novogentSent ?? [],
      );
      return sent.flatMap((note) =>
        typeof note === "object" && note !== null && "botId" in note && "body" in note
          ? [
              {
                botId: String(note.botId),
                body: String(note.body),
                silent: "silent" in note && note.silent === true,
              },
            ]
          : [],
      );
    };

    // Hidden text: the note names the Bot and says it replied, without the reply; bora, turned
    // off, sends none.
    await page.goto(new URL("/", page.url()).href);
    await settled(fixtures.ada);
    await settled(fixtures.bora);
    const seen = session.notes().length;
    await hide();
    // A reply the person stopped, here from another device, is no news and repeats no older one.
    const adaFace = page.locator(`[data-face-peek="${fixtures.ada}"]`).filter({ visible: true });
    const stopped = "Tell me everything [[scenario: long]]";
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: stopped }, cookies);
    await expect(adaFace.locator(".ng-face")).toHaveAttribute("data-state", /thinking|working/, {
      timeout: 60_000,
    });
    await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
    await settled(fixtures.ada);
    await page.waitForTimeout(5_000);
    expect(await sentNotes(), "a stopped reply sends no note").toEqual([]);
    const hidden = `Hidden note ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: hidden }, cookies);
    const boraTag = `Muted note ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.bora, text: boraTag }, cookies);
    await expect
      .poll(async () => (await sentNotes()).map((note) => note.botId), { timeout: 90_000 })
      .toContain(fixtures.ada);
    // A note that never comes is shown by bora's reply being stored, then a moment for the page.
    await expect
      .poll(
        async () => {
          const chat = await rpc(
            stack,
            "bots/history",
            { botId: fixtures.bora, limit: 20 },
            cookies,
          ).catch(() => null);
          return JSON.stringify(chat ?? "").includes(`Fake reply: ${boraTag}`);
        },
        { timeout: 90_000 },
      )
      .toBe(true);
    await page.waitForTimeout(3_000);
    expect(await sentNotes(), "ada's note says it replied, and bora sends none").toEqual([
      { botId: fixtures.ada, body: "Sent a reply", silent: false },
    ]);
    if (session.recording) {
      expect(session.notes().slice(seen), "the desktop shows the note without the reply").toEqual([
        { summary: adaName, body: "Sent a reply" },
      ]);
    } else {
      unreached(
        info,
        "note-choices-shown",
        "notes are read from the notification service on a Linux recording session only",
      );
    }
    await show();

    // Quiet hours around now: the note still comes, asked to be silent. Electron passes `silent`
    // to macOS and Windows; its Linux notes never ask for a sound, so the stand-in cannot tell.
    const clock = new Date();
    const minute = clock.getHours() * 60 + clock.getMinutes();
    await rpc(
      stack,
      "notifications/update",
      {
        hideContent: false,
        quietHours: { start: (minute + 1380) % 1440, end: (minute + 60) % 1440 },
      },
      cookies,
    );
    await page.reload();
    await settled(fixtures.ada);
    const before = session.notes().length;
    await hide();
    const quiet = `Quiet note ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: quiet }, cookies);
    await expect
      .poll(async () => (await sentNotes()).find((note) => note.body.includes(quiet)), {
        timeout: 90_000,
      })
      .toMatchObject({ botId: fixtures.ada, silent: true });
    if (session.recording) {
      await expect
        .poll(
          () =>
            session
              .notes()
              .slice(before)
              .map((note) => note.body),
          { timeout: 30_000 },
        )
        .toEqual([expect.stringContaining(quiet)]);
    }
    unreached(
      info,
      "quiet-hours-sound",
      "only macOS and Windows show that a silent note makes no sound",
    );
    await info.attach("notes", {
      body: JSON.stringify(
        { sent: await sentNotes(), shown: session.notes().slice(seen) },
        null,
        2,
      ),
      contentType: "application/json",
    });
    await show();
  } finally {
    await rpc(
      stack,
      "notifications/update",
      { hideContent: false, quietHours: null },
      cookies,
    ).catch(() => undefined);
    await rpc(stack, "notifications/setBot", { botId: fixtures.bora, level: "all" }, cookies).catch(
      () => undefined,
    );
  }
});

test("an escalation reaches a native note with answer buttons, and a button answers it with the window hidden", async ({
  stack,
  owner,
  desktop: session,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `arbiter-${tag}`;
  const bot = await createBot(
    stack,
    { profileName, name: `Arbiter ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    // The window learns which escalations already wait before it tells about new ones.
    const firstLoad = page.waitForResponse(/\/rpc\/company\/waiting/, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await firstLoad;
    await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());

    const title = `Desktop decision ${tag}?`;
    await rpc(
      stack,
      "bots/send",
      { botId: bot, text: `[[scenario: escalate ${title}|30]]` },
      cookies,
    );
    const decisionId = async (): Promise<string | null> => {
      const found = await rpc(stack, "company/decisions", { query: title, limit: 5 }, cookies);
      const list =
        typeof found === "object" && found !== null && "decisions" in found ? found.decisions : [];
      const first: unknown = Array.isArray(list) ? list[0] : undefined;
      return typeof first === "object" && first !== null && "id" in first ? String(first.id) : null;
    };
    await expect.poll(decisionId, { timeout: 120_000 }).not.toBeNull();
    const id = String(await decisionId());
    if (session.recording) {
      await expect
        .poll(() => session.shown().find((note) => note.body.includes(title)), { timeout: 60_000 })
        .toMatchObject({
          summary: expect.stringContaining(`Arbiter ${tag}`),
          actions: expect.arrayContaining([
            expect.objectContaining({ label: "Renew for a year" }),
            expect.objectContaining({ label: "Move to a cheaper host" }),
          ]),
        });
      const note = session.shown().find((each) => each.body.includes(title));
      const button = note?.actions.find((action) => action.label === "Move to a cheaper host");
      if (!note || !button) throw new Error("The decision's note has no second button.");
      await info.attach("decision note", {
        body: JSON.stringify(note, null, 2),
        contentType: "application/json",
      });
      session.press(note.id, button.key);
      await expect
        .poll(
          async () => {
            const view = await rpc(stack, "company/decision", { id }, cookies);
            return typeof view === "object" && view !== null && "choice" in view
              ? view.choice
              : null;
          },
          { timeout: 60_000, message: "the button answers the escalation" },
        )
        .toBe("2");
      expect(
        await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()),
        "the answer needs no window",
      ).toBe(false);
    } else {
      unreached(
        info,
        "decision-note",
        "notes and their buttons are read from the notification service on a Linux recording session only",
      );
    }
  } finally {
    await shell?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
  unreached(
    info,
    "decision-note-os",
    "the notification servers of macOS and Windows; the Linux stand-in server sends the button press as the desktop does",
  );
});

test("a budget set in the window tells at its warning share and stops the Bot at its limit, each in a native note", async ({
  stack,
  owner,
  desktop: session,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `tally-${tag}`;
  // The fake model costs $0.04 a turn: the warning at $0.06 comes on the second, the stop on the third.
  const limit = "0.12";
  const bot = await createBot(
    stack,
    { profileName, name: `Tally ${tag}`, hue: 90, role: "", soul: "" },
    cookies,
  );
  const spent = async (): Promise<{ spent: number; stoppedBy: unknown }> => {
    const state = await rpc(stack, "budget/state", undefined, cookies);
    const bots = typeof state === "object" && state !== null && "bots" in state ? state.bots : [];
    const mine: unknown = Array.isArray(bots)
      ? bots.find(
          (each: unknown) =>
            typeof each === "object" && each !== null && "botId" in each && each.botId === bot,
        )
      : undefined;
    return typeof mine === "object" && mine !== null && "spent" in mine && "stoppedBy" in mine
      ? { spent: Number(mine.spent), stoppedBy: mine.stoppedBy }
      : { spent: 0, stoppedBy: null };
  };
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await openWorkspace(page);
    await page.locator("main a#company-budget").click();
    const row = page.locator(`[id="budget-bot-${bot}"]`);
    await row.locator('[data-action="edit-budget"]').click();
    // The wide page edits a budget in a panel beside the table, a phone in a sheet.
    const editor = page.locator("form[data-budget-editor]");
    await editor.locator('input[name="limit"]').fill(limit);
    await editor.locator('input[name="warn"]').fill("50");
    await editor.locator('button[type="submit"]').click();
    await expect(row.locator('[role="meter"]')).toBeVisible({ timeout: 30_000 });
    await shoot(shell, page, info, "company-budget", "en", { widths: [1280] });
    await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());

    // Spend can show at the limit a moment before the stop is recorded; a turn sent then is
    // refused and costs nothing, so the stop is what arrives.
    for (let turn = 1; turn <= 5; turn += 1) {
      const before = await spent();
      if (before.stoppedBy) break;
      await rpc(
        stack,
        "bots/send",
        { botId: bot, text: `Desktop budget turn ${turn}` },
        cookies,
      ).catch((error: unknown) => {
        if (!(error instanceof Refused && error.code === "BUDGET_STOPPED")) throw error;
      });
      await expect
        .poll(
          async () => {
            const now = await spent();
            return now.spent > before.spent || Boolean(now.stoppedBy);
          },
          { timeout: 60_000, message: "the turn's cost is read, or the stop" },
        )
        .toBe(true);
    }
    expect((await spent()).stoppedBy, "the budget stopped the Bot").toBe("bot");
    if (session.recording) {
      const mine = () =>
        session
          .shown()
          .filter((note) => note.summary.includes(`Tally ${tag}`) && note.body.includes("$0.12"));
      await expect.poll(() => mine().length, { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
      await info.attach("budget notes", {
        body: JSON.stringify(mine(), null, 2),
        contentType: "application/json",
      });
    } else {
      unreached(
        info,
        "budget-note",
        "notes are read from the notification service on a Linux recording session only",
      );
    }
  } finally {
    await shell?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    await rpc(stack, "budget/set", { team: null, botId: bot, limitCents: null }, cookies).catch(
      () => undefined,
    );
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
  unreached(
    info,
    "budget-note-click",
    "the stand-in notification service does not send a click back",
  );
});

test("a Bot's login step reaches a native note, the window's card takes the computer over and hands it back, and the Bot carries on", async ({
  stack,
  owner,
  desktop: session,
  launch,
  shellData,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `steward-${tag}`;
  const name = `Steward ${tag}`;
  const step = `Sign in to the desk site ${tag}`;
  const bot = await createBot(stack, { profileName, name, hue: 140, role: "", soul: "" }, cookies);
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    // The window learns which requests already wait before it tells about new ones.
    const firstLoad = page.waitForResponse(/\/rpc\/company\/waiting/, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await firstLoad;
    await resize(shell, page, 1280);
    await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());

    await rpc(
      stack,
      "bots/send",
      { botId: bot, text: `Please sign in [[scenario: takeover ${step}]]` },
      cookies,
    );
    const askId = async (): Promise<string | null> => {
      const status = await rpc(stack, "computer/status", { botId: bot }, cookies);
      const ask =
        typeof status === "object" && status !== null && "ask" in status ? status.ask : null;
      return typeof ask === "object" && ask !== null && "id" in ask ? String(ask.id) : null;
    };
    await expect.poll(askId, { timeout: 120_000 }).not.toBeNull();
    const id = String(await askId());
    if (session.recording) {
      await expect
        .poll(() => session.shown().find((note) => note.body.includes(step)), { timeout: 60_000 })
        .toMatchObject({
          summary: expect.stringContaining(name),
          body: `Needs you on its computer: ${step}`,
        });
      const note = session.shown().find((each) => each.body.includes(step));
      if (!note) throw new Error("The request's note is missing.");
      await info.attach("takeover note", {
        body: JSON.stringify(note, null, 2),
        contentType: "application/json",
      });
      // Opening the note brings the window to the Bot's chat, where its card waits.
      session.press(note.id, "default");
      await expect(page).toHaveURL(`${stack.web}/bots/${bot}`, { timeout: 30_000 });
    } else {
      unreached(
        info,
        "takeover-note",
        "notes are read from the notification service on a Linux recording session only",
      );
      await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
      await page.goto(`${stack.web}/bots/${bot}`);
    }
    const log = page.getByRole("log");
    const card = log.locator(`section[data-event="takeover"][data-decision="${id}"]`);
    // Hermes runs a Bot's computer on Linux hosts only; elsewhere nobody can take it over.
    const computer = await rpc(stack, "computer/status", { botId: bot }, cookies);
    if (
      !(
        typeof computer === "object" &&
        computer !== null &&
        "supported" in computer &&
        computer.supported === true
      )
    ) {
      await expect(card).toHaveAttribute("data-state", "unavailable", { timeout: 60_000 });
      await expect(card).toContainText(step);
      unreached(
        info,
        "takeover-card",
        "Hermes runs a Bot's computer on Linux hosts only, and this run's development Hermes is on another",
      );
      return;
    }
    await expect(card).toHaveAttribute("data-state", "off", { timeout: 60_000 });
    await expect(card).toContainText(step);
    await shoot(shell, page, info, "takeover-card", "en", { widths: [1280] });

    await card.locator('[data-takeover-action="turn-on"]').click();
    const viewer = page.locator("dialog[data-live-viewer]");
    await expect(viewer).toHaveAttribute("data-control", "you", { timeout: 180_000 });
    await expect(viewer.locator("[data-computer-ask]")).toContainText(step);
    await shoot(shell, page, info, "takeover-viewer", "en", { widths: [1280] });
    await viewer.locator('[data-computer-action="give-back"]').click();
    await expect(viewer).toHaveCount(0, { timeout: 30_000 });
    await expect
      .poll(async () => JSON.stringify(await rpc(stack, "bots/history", { botId: bot }, cookies)), {
        timeout: 120_000,
        message: "the Bot carries on after the hand-back",
      })
      .toContain(`Back on my computer after \\"${step}\\". Carrying on from there.`);
    await page.goto(`${stack.web}/bots/${bot}`);
    await expect(card).toHaveAttribute("data-state", "handed-back", { timeout: 60_000 });
    await expect(log.getByText("Carrying on from there.").last()).toBeVisible({ timeout: 60_000 });
  } finally {
    await shell?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    await rpc(stack, "computer/stop", { botId: bot, force: true }, cookies, 120_000).catch(
      () => undefined,
    );
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
  unreached(
    info,
    "takeover-note-os",
    "the notification servers of macOS and Windows; the Linux stand-in server sends the click as the desktop does",
  );
});
