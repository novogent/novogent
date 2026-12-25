import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { NOVOGENT_MARK } from "@novogent/tokens";
import type { MenuItemConstructorOptions as Item } from "electron";

import { isOpenRequest, isWake } from "../shared/channels.ts";
import {
  attentionCount,
  attentionSchema,
  CompanyNotes,
  EMPTY_ATTENTION,
  notePath,
  noteSchema,
} from "./attention.ts";
import {
  followLocal,
  frontCompany,
  markLocal,
  partitionOf,
  removeStrayPartitions,
  shellLabel,
  withCapture,
  withCompany,
  withCompanyAt,
  withoutCompany,
  workspaceLink,
} from "./companies.ts";
import { chatPath } from "./deep-link.ts";
import {
  appIcon,
  badgeIcon,
  countLabel,
  FRAME_GROUND,
  oklchToRgb,
  templateIcon,
  toHex,
  trayIcon,
  windowBackground,
  type Bitmap,
} from "./icon.ts";
import { menuTemplate, type MenuActions, type MenuCompany } from "./menu.ts";
import { probeServer } from "./probe.ts";
import { besideBounds, onScreen, panelBounds, settingsStore } from "./state.ts";
import { createStrings, startLanguage } from "./strings.ts";
import {
  menuPointSchema,
  TITLE_BAR_COLORS,
  TITLE_BAR_HEIGHT,
  titleBarOptions,
} from "./title-bar.ts";
import {
  macKeys,
  TRAY_BOTS,
  trayCount,
  trayPanelState,
  trayTemplate,
  trayTooltip,
  type TrayActions,
} from "./tray-menu.ts";
import { TrayPictures } from "./tray-pictures.ts";

const noop = () => undefined;
const actions: MenuActions = {
  openHome: noop,
  openSettings: noop,
  quickChat: noop,
  showScreen: noop,
  addCompany: noop,
  changeServer: noop,
  removeCompany: noop,
  openCompany: noop,
  about: noop,
  updates: noop,
  runOnComputer: noop,
};
const trayActions: TrayActions = {
  openBot: noop,
  open: noop,
  quickChat: noop,
  computer: null,
  stopWork: noop,
  unlock: noop,
  quit: noop,
};

/** Runs a menu item's click, which in the shell reads none of the arguments Electron passes. */
const press = (entry: Item | undefined) =>
  entry?.click?.(undefined as never, undefined as never, undefined as never);

const ACME = "4f6d1c2e-8b1a-4c3d-9e2f-0a1b2c3d4e5f";
const NORTH = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const ADA = "b~aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const BORA = "b~bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const MAIN = "b~cccccccccccccccccccccccccccccccc";

const item = (id: string, name: string, line = "") => ({ id, name, line });

test("the attention a page reports is checked and trimmed before it reaches a native menu", () => {
  const parsed = attentionSchema.parse({
    waiting: [item(ADA, "Ada", "Wants your OK:\n  run\tthe report")],
    unread: [item(ADA, "Ada", "x"), item(BORA, "Bora", "y".repeat(500))],
    quickChat: { id: MAIN, name: "Neo" },
  });
  assert.equal(parsed.waiting[0]?.line, "Wants your OK: run the report");
  assert.equal(parsed.unread[1]?.line.length, 120);
  assert.equal(attentionCount(parsed), 2, "a Bot counts once");
  assert.equal(attentionCount(EMPTY_ATTENTION), 0);
  assert.equal(
    attentionSchema.safeParse({ waiting: [item("../x", "X")], unread: [], quickChat: null })
      .success,
    false,
    "a path cannot identify a Bot",
  );
  assert.equal(
    attentionSchema.safeParse({ ...parsed, quickChat: { id: "default", name: "Neo" } }).success,
    false,
  );
  assert.equal(noteSchema.safeParse({ botId: "ada", title: "Ada", body: "x" }).success, false);
  assert.equal(noteSchema.safeParse({ botId: ADA, title: "", body: "x" }).success, false);
  assert.equal(
    noteSchema.safeParse({ botId: ADA, title: "Ada", body: "x", silent: true }).data?.silent,
    true,
  );
  assert.equal(
    noteSchema.safeParse({ botId: ADA, title: "Ada", body: "x", silent: "yes" }).success,
    false,
    "quiet hours travel as a boolean",
  );
  assert.equal(
    noteSchema.safeParse({
      title: "Company budget",
      body: "x",
      budget: { botId: null, team: null },
    }).success,
    true,
    "a company budget's note is about no Bot",
  );
  assert.equal(
    noteSchema.safeParse({ title: "Ada", body: "x", budget: { botId: "../x", team: null } })
      .success,
    false,
    "a path cannot identify a budget's Bot",
  );
  assert.equal(noteSchema.safeParse({ title: "Ada", body: "x" }).success, false);
});

test("each company keeps its own notices and rejects replay, replaced clicks and signed-out actions", () => {
  const first = new CompanyNotes();
  const second = new CompanyNotes();
  const note = noteSchema.parse({
    botId: ADA,
    title: "Ada",
    body: "Ready",
    topic: "thread:4",
    eventId: "step",
  });
  assert.equal(notePath(note), `/bots/${ADA}?topic=thread%3A4`);
  assert.equal(noteSchema.safeParse({ ...note, topic: "../other" }).success, false);
  assert.equal(noteSchema.safeParse({ ...note, server: "https://other.example" }).success, false);
  assert.equal(isOpenRequest({ path: notePath(note), focus: false, activeOnly: true }), true);
  assert.equal(isOpenRequest({ path: notePath(note), focus: false, activeOnly: 1 }), false);
  let closed = 0;
  const show = () => ({
    close: () => {
      closed++;
    },
  });
  const old = first.register(note, show());
  const other = second.register(note, show());
  assert.ok(old && other);
  assert.equal(first.register(note, show()), null);
  const anotherTopic = first.register({ ...note, topic: "other" }, show());
  assert.ok(anotherTopic);
  assert.equal(closed, 0);
  const next = first.register({ ...note, eventId: "next" }, show());
  assert.ok(next);
  assert.equal(closed, 1);
  assert.equal(old(), false, "late callback cannot consume the replacement");
  assert.equal(anotherTopic(), true);
  assert.equal(anotherTopic(), false);
  assert.equal(
    first.register({ ...note, topic: "other" }, show()),
    null,
    "wake replay after click",
  );
  first.clear();
  assert.equal(closed, 2);
  assert.equal(next(), false, "after sign-out");
  assert.equal(other(), true, "the other company's note survived");
});

test("the tray lists who needs the person, folds the rest and offers quick chat", async () => {
  const { t } = await createStrings("en");
  const waiting = Array.from({ length: TRAY_BOTS + 2 }, (_, index) =>
    item(`b~${index.toString(16).padStart(32, "0")}`, `Bot ${index}`, "Asks you a question"),
  );
  const attention = { waiting, unread: [], quickChat: { id: MAIN, name: "Neo" } };
  const one = [{ id: ACME, label: "novogent.acme.com", attention }];
  const template = trayTemplate({
    companies: one,
    front: ACME,
    t,
    quickChatAccelerator: "CommandOrControl+Shift+Space",
    locked: false,
    actions: trayActions,
  });
  const labels = template.map((entry) => entry.label ?? entry.type);
  assert.equal(labels[0], "10 Bots need you");
  assert.equal(
    labels[1],
    "Bot 0: Asks you a question",
    "one company lists its Bots without its name",
  );
  assert.ok(labels.includes("2 more"));
  assert.ok(labels.includes("Open Novogent"));
  assert.ok(labels.includes("Chat with Neo"));
  assert.equal(trayTooltip(one, t, "Novogent"), "10 Bots need you");
  assert.equal(trayTooltip([], t, "Novogent Dev"), "Novogent Dev");
  const empty = trayTemplate({
    companies: [],
    front: null,
    t,
    quickChatAccelerator: "x",
    locked: false,
    actions: trayActions,
  });
  assert.equal(empty[0]?.label, "Nothing waits for you");
  assert.equal(empty.find((entry) => entry.id === "quick-chat")?.enabled, false);
});

test("a locked app's tray says how many wait and names nobody", async () => {
  const { t } = await createStrings("en");
  let unlocked = 0;
  const waiting = [{ id: ADA, name: "Ada", line: "Wants your OK" }];
  const template = trayTemplate({
    companies: [
      { id: ACME, label: "acme", attention: { waiting, unread: [], quickChat: waiting[0]! } },
    ],
    front: ACME,
    t,
    quickChatAccelerator: "x",
    locked: true,
    actions: { ...trayActions, unlock: () => (unlocked += 1) },
  });
  assert.deepEqual(
    template.map((entry) => entry.label ?? entry.type),
    ["1 Bot needs you", "separator", "Unlock Novogent", "separator", "Quit Novogent"],
  );
  press(template.find((entry) => entry.id === "unlock"));
  assert.equal(unlocked, 1);
});

test("a command of a Bot on this computer can be ended from the tray, also behind the lock", async () => {
  const { t } = await createStrings("en");
  let stopped = 0;
  for (const locked of [false, true]) {
    const template = trayTemplate({
      companies: [],
      front: null,
      t,
      quickChatAccelerator: "x",
      locked,
      working: 2,
      actions: { ...trayActions, stopWork: () => (stopped += 1) },
    });
    assert.equal(template[0]?.label, "2 commands of Bots are running on this computer");
    press(template.find((entry) => entry.id === "stop-work"));
  }
  assert.equal(stopped, 2);
  assert.match(trayTooltip([], t, "Novogent", 1), /^1 command/);
  assert.notDeepEqual(templateIcon(18, 0, true).data, templateIcon(18).data);
  assert.notDeepEqual(trayIcon(16, 0, true).data, trayIcon(16, 0).data);
});

test("the menu bar's panel lists the same Bots with their faces, and nobody while locked", async () => {
  const strings = await createStrings("en");
  const { avatar: _unknown, ...ada } = attentionSchema.parse({
    waiting: [{ ...item(ADA, "Ada", "Wants your OK"), hue: 40, avatar: { shape: "from-later" } }],
    unread: [],
    quickChat: null,
  }).waiting[0]!;
  assert.equal(_unknown, null, "a look this app does not know leaves the Bot in the count");
  const panel = (locked: boolean) =>
    trayPanelState({
      companies: [
        {
          id: ACME,
          label: "Acme (acme.example.com)",
          name: "Acme",
          host: "acme.example.com",
          hue: 95,
          colour: null,
          logo: null,
          attention: {
            waiting: [ada],
            unread: [item(BORA, "Bora", "Done")],
            quickChat: { id: MAIN, name: "Neo" },
          },
        },
      ],
      front: ACME,
      strings,
      quickChatAccelerator: "CommandOrControl+Shift+Space",
      locked,
      working: 1,
      computer: true,
      picture: () => null,
    });
  const open = panel(false);
  assert.equal(open.strings.title, "2 Bots need you");
  assert.deepEqual(open.quickChat, { label: "Chat with Neo", keys: "⇧⌘Space" });
  assert.deepEqual(
    open.workspaces[0]?.bots.map(({ name, waiting, hue }) => [name, waiting, hue]),
    [
      ["Ada", true, 40],
      ["Bora", false, null],
    ],
  );
  const locked = JSON.stringify(panel(true));
  for (const name of ["Ada", "Bora", "Acme", "Neo"]) assert.ok(!locked.includes(name), name);
  assert.match(locked, /1 command/, "what runs here can be ended behind the lock");
  assert.equal(macKeys("CommandOrControl+Alt+Shift+Space"), "⌥⇧⌘Space");
});

test("the panel stands under its icon, inside the screen", () => {
  const area = { x: 0, y: 30, width: 1440, height: 870 };
  const icon = { x: 700, y: 0, width: 40, height: 30 };
  assert.deepEqual(panelBounds(icon, 300, area), { x: 550, y: 36, width: 340, height: 300 });
  const edge = panelBounds({ ...icon, x: 1400 }, 5000, area);
  assert.equal(edge.x + edge.width, 1434);
  assert.equal(edge.y + edge.height, 894);
});

test("a Bot's picture is read once, and only a picture", async () => {
  const asked: string[] = [];
  let arrived = 0;
  const pictures = new TrayPictures(
    (_workspace, path) => {
      asked.push(path);
      const type = path.includes("page") ? "text/html" : "image/png";
      return Promise.resolve(new Response("x", { headers: { "content-type": type } }));
    },
    () => (arrived += 1),
  );
  for (const path of ["/bot-images/a?v=1", "/bot-images/page?v=1"]) {
    assert.equal(pictures.of(ACME, path), null);
    assert.equal(pictures.of(ACME, path), null);
  }
  await new Promise((done) => setImmediate(done));
  assert.equal(pictures.of(ACME, "/bot-images/a?v=1"), "data:image/png;base64,eA==");
  assert.equal(pictures.of(ACME, "/bot-images/page?v=1"), null);
  assert.deepEqual([asked.length, arrived], [2, 1]);
});

test("the chat windows open chats and nothing else", () => {
  assert.equal(chatPath(`/bots/${ADA}?row=12&with=${BORA}`), `/bots/${ADA}`);
  assert.equal(chatPath("/groups/g1/"), "/groups/g1");
  for (const path of ["/", "/settings", `/bots/${ADA}/about`, "/bots/new", "//other.site/bots/x"])
    assert.equal(chatPath(path), null, path);
});

test("with several companies the tray counts them all and names each company's Bots", async () => {
  const { t } = await createStrings("en");
  const opened: string[] = [];
  const companies = [
    {
      id: ACME,
      label: "novogent.acme.com",
      attention: { waiting: [item(ADA, "Ada", "Wants your OK")], unread: [], quickChat: null },
    },
    { id: "quiet", label: "quiet.example.com", attention: EMPTY_ATTENTION },
    {
      id: NORTH,
      label: "192.168.1.5:5732",
      attention: {
        waiting: [],
        unread: [{ ...item(ADA, "Ada", "Done"), topic: "thread:4" }, item(BORA, "Bora", "")],
        quickChat: { id: BORA, name: "Bora" },
      },
    },
  ];
  assert.equal(trayCount(companies), 3, "the same Bot name in two companies counts twice");
  const template = trayTemplate({
    companies,
    front: NORTH,
    t,
    quickChatAccelerator: "x",
    locked: false,
    actions: {
      ...trayActions,
      openBot: (company, bot, topic) => opened.push(`${company}/${bot}/${topic}`),
    },
  });
  assert.deepEqual(
    template.map((entry) => entry.label ?? entry.type),
    [
      "3 Bots need you",
      "novogent.acme.com",
      "Ada: Wants your OK",
      "192.168.1.5:5732",
      "Ada: Done",
      "Bora",
      "separator",
      "Open novogent.acme.com",
      "Open quiet.example.com",
      "Open 192.168.1.5:5732",
      "Chat with Bora",
      "separator",
      "Quit Novogent",
    ],
  );
  press(template.find((entry) => entry.label === "Ada: Done"));
  assert.deepEqual(opened, [`${NORTH}/${ADA}/thread:4`], "a topic opens in its own company");
});

const labelsOf = (items: Item[]): string[] => items.map((entry) => entry.label ?? "");

test("the menus speak the person's language on every system", async () => {
  const en = await createStrings("en");
  const tr = await createStrings("tr");
  const acme: MenuCompany = { id: ACME, label: "novogent.acme.com", front: true };
  const linux = menuTemplate({
    platform: "linux",
    t: tr.t,
    dev: false,
    companies: [acme],
    quickChatAccelerator: "CommandOrControl+Shift+Space",
    showScreenAccelerator: "CommandOrControl+Shift+2",
    installedHere: false,
    update: null,
    actions,
  });
  assert.deepEqual(labelsOf(linux), ["Dosya", "Düzen", "Görünüm", "Git", "Pencere", "Yardım"]);
  const mac = menuTemplate({
    platform: "darwin",
    t: en.t,
    dev: true,
    companies: [],
    quickChatAccelerator: "CommandOrControl+Shift+Space",
    showScreenAccelerator: "CommandOrControl+Shift+2",
    installedHere: false,
    update: null,
    actions,
  });
  // A development run names its app menu apart from the installed app's.
  assert.deepEqual(labelsOf(mac), ["Novogent Dev", "File", "Edit", "View", "Go", "Window"]);
  const all = (items: Item[]): Item[] =>
    items.flatMap((entry) => [entry, ...(Array.isArray(entry.submenu) ? all(entry.submenu) : [])]);
  for (const entry of all(mac)) {
    if (entry.type === "separator") continue;
    assert.ok(entry.label, `every item has a label (${entry.role ?? entry.id})`);
  }
  assert.equal(all(mac).find((entry) => entry.id === "quick-chat")?.enabled, false);
  // Both keys are global shortcuts, which the menu only shows.
  const screen = all(linux).find((entry) => entry.id === "show-screen");
  assert.deepEqual(
    [screen?.accelerator, screen?.registerAccelerator, screen?.enabled],
    ["CommandOrControl+Shift+2", false, true],
  );
  assert.ok(all(mac).some((entry) => entry.role === "toggleDevTools"));
  assert.ok(!all(linux).some((entry) => entry.role === "toggleDevTools"));
  assert.equal(all(mac).find((entry) => entry.id === "remove-company")?.visible, false);
  assert.equal(
    all(linux).find((entry) => entry.id === "remove-company")?.label,
    "novogent.acme.com adresini uygulamadan kaldır",
  );
  assert.ok(
    !all(linux).some((entry) => entry.id?.startsWith("company:")),
    "one company needs no switching",
  );
});

test("the menu runs the installer for this computer's Novogent, or offers to install it", async () => {
  const { t } = await createStrings("en");
  const ran: string[] = [];
  const submenu = (installedHere: boolean) => {
    const template = menuTemplate({
      platform: "linux",
      t,
      dev: false,
      companies: [],
      quickChatAccelerator: "x",
      showScreenAccelerator: "x",
      installedHere,
      update: null,
      actions: { ...actions, runOnComputer: (flow) => ran.push(flow) },
    });
    const file = template.find((entry) => entry.label === "File");
    const computer = (Array.isArray(file?.submenu) ? file.submenu : []).find(
      (entry) => entry.id === "computer",
    );
    return Array.isArray(computer?.submenu) ? computer.submenu : [];
  };
  assert.deepEqual(
    submenu(false).map((entry) => entry.label),
    [
      "Install Novogent on this computer",
      "Connect Hermes to an existing workspace",
      "Check this computer",
    ],
  );
  const installed = submenu(true);
  assert.ok(installed.some((entry) => entry.label === "Remove Novogent from this computer"));
  press(installed.find((entry) => entry.id === "computer:restart"));
  press(installed.find((entry) => entry.id === "computer:companion"));
  assert.deepEqual(ran, ["restart", "companion"]);
});

test("the menu checks for an update, or installs the one waiting, where the app updates itself", async () => {
  const { t } = await createStrings("en");
  const pressed: string[] = [];
  const help = (update: "check" | "install" | null) => {
    const template = menuTemplate({
      platform: "linux",
      t,
      dev: false,
      companies: [],
      quickChatAccelerator: "x",
      showScreenAccelerator: "x",
      installedHere: true,
      update,
      actions: { ...actions, updates: () => pressed.push(String(update)) },
    });
    const menu = template.find((entry) => entry.label === "Help");
    return Array.isArray(menu?.submenu) ? menu.submenu : [];
  };
  assert.deepEqual(labelsOf(help(null)), ["About Novogent"]);
  assert.deepEqual(labelsOf(help("check")), ["About Novogent", "Check for updates…"]);
  press(help("install").find((entry) => entry.id === "updates"));
  assert.deepEqual(pressed, ["install"]);
});

test("with several companies the Window menu switches between them, one key each", async () => {
  const { t } = await createStrings("en");
  const opened: string[] = [];
  const companies: MenuCompany[] = Array.from({ length: 10 }, (_, index) => ({
    id: `company-${index}`,
    label: `c${index}.example.com`,
    front: index === 1,
  }));
  for (const platform of ["linux", "darwin"] as const) {
    const template = menuTemplate({
      platform,
      t,
      dev: false,
      companies,
      quickChatAccelerator: "x",
      showScreenAccelerator: "x",
      installedHere: false,
      update: null,
      actions: { ...actions, openCompany: (id) => opened.push(id) },
    });
    const window = template.find((entry) => entry.label === "Window");
    const items = (Array.isArray(window?.submenu) ? window.submenu : []).filter((entry) =>
      entry.id?.startsWith("company:"),
    );
    assert.equal(items.length, 10, platform);
    assert.deepEqual(
      items.slice(0, 2).map(({ label, type, checked, accelerator }) => ({
        label,
        type,
        checked,
        accelerator,
      })),
      [
        { label: "c0.example.com", type: "radio", checked: false, accelerator: "CmdOrCtrl+1" },
        { label: "c1.example.com", type: "radio", checked: true, accelerator: "CmdOrCtrl+2" },
      ],
    );
    assert.equal(items[9]?.accelerator, undefined, "a tenth company has no key");
    press(items[0]);
  }
  assert.deepEqual(opened, ["company-0", "company-0"]);
});

test("the shell starts in the stored language, else the system's", () => {
  assert.equal(startLanguage("tr", ["en-US"]), "tr");
  assert.equal(startLanguage(undefined, ["tr-TR", "en"]), "tr");
  assert.equal(startLanguage(undefined, ["xx-XX"]), "en");
});

test("settings survive a restart, and a field that no longer reads is dropped alone", () => {
  const directory = mkdtempSync(join(tmpdir(), "novogent-desktop-settings-"));
  try {
    const file = join(directory, "desktop.json");
    const store = settingsStore(file, noop);
    assert.deepEqual(store.read(), { companies: [] });
    store.update({
      companies: [{ id: ACME, server: "https://novogent.example.com" }],
      front: ACME,
      language: "tr",
    });
    assert.deepEqual(settingsStore(file, noop).read(), {
      companies: [{ id: ACME, server: "https://novogent.example.com" }],
      front: ACME,
      language: "tr",
    });
    writeFileSync(
      file,
      JSON.stringify({
        companies: [
          { id: ACME, server: "http://203.0.113.9" },
          { id: NORTH, server: "https://north.example.com", window: { x: "far" } },
          { id: ACME, server: "https://north.example.com" },
          { id: "not-an-id", server: "https://other.example.com" },
        ],
        front: "not-an-id",
        language: "tr",
      }),
    );
    const kept = settingsStore(file, noop).read();
    assert.deepEqual(
      kept.companies,
      [{ id: NORTH, server: "https://north.example.com", window: undefined }],
      "plain http to a public host, a second copy of an address, a bad id and a bad place are each dropped alone",
    );
    assert.equal(kept.front, undefined);
    assert.equal(kept.language, "tr");
    writeFileSync(file, "{ not json");
    assert.deepEqual(settingsStore(file, noop).read(), { companies: [] });
    assert.ok(readFileSync(file, "utf8").length > 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const screen = [{ x: 0, y: 0, width: 1920, height: 1080 }];
  assert.equal(
    onScreen({ x: 100, y: 100, width: 800, height: 600, maximized: false }, screen),
    true,
  );
  assert.equal(
    onScreen({ x: 3000, y: 100, width: 800, height: 600, maximized: false }, screen),
    false,
  );
});

test("a window opened from another sits a step beside it, and inside the screen when that one fills it", () => {
  const area = { x: 0, y: 0, width: 1920, height: 1080 };
  const least = { width: 380, height: 560 };
  assert.deepEqual(
    besideBounds({ x: 100, y: 100, width: 800, height: 600, maximized: false }, area, least),
    { x: 132, y: 132, width: 800, height: 600, maximized: false },
  );
  assert.deepEqual(
    besideBounds({ x: 0, y: 0, width: 1920, height: 1080, maximized: true }, area, least),
    { x: 32, y: 32, width: 1888, height: 1048, maximized: false },
  );
});

test("companies are added, moved and removed by id, and the one in front is the last used", () => {
  const one = withCompany([], ACME, "https://novogent.acme.com");
  const two = withCompany(one, NORTH, "https://north.example.com");
  assert.deepEqual(
    two.map((company) => company.id),
    [ACME, NORTH],
    "a new company goes last",
  );
  const moved = withCompany(two, ACME, "https://acme.example.com");
  assert.deepEqual(
    moved.map((company) => company.server),
    ["https://acme.example.com", "https://north.example.com"],
    "a new address keeps the company's place",
  );
  assert.deepEqual(
    withCompanyAt(two, NORTH, 0).map((company) => company.id),
    [NORTH, ACME],
    "a company moves to the place the person gave it",
  );
  assert.equal(withCompanyAt(two, NORTH, 2), two, "a place outside the list changes nothing");
  assert.equal(withCompanyAt(two, "gone", 0), two, "an unknown company changes nothing");
  assert.deepEqual(withoutCompany(moved, ACME), [
    { id: NORTH, server: "https://north.example.com" },
  ]);
  assert.equal(frontCompany({ companies: moved, front: NORTH })?.id, NORTH);
  assert.equal(frontCompany({ companies: moved, front: undefined })?.id, ACME);
  assert.equal(frontCompany({ companies: moved, front: "gone" })?.id, ACME);
  assert.equal(frontCompany({ companies: [] }), null);
  assert.equal(partitionOf(ACME), `persist:company-${ACME}`);
});

test("what a company may record with is kept for its address and not for the next one", () => {
  const server = "https://novogent.acme.com";
  const allowed = withCapture(withCompany([], ACME, server), ACME, ["microphone"]);
  assert.deepEqual(withCapture(allowed, ACME, ["microphone", "camera"])[0]?.capture, [
    "microphone",
    "camera",
  ]);
  assert.deepEqual(withCompany(allowed, ACME, server), allowed);
  assert.deepEqual(withCompany(allowed, ACME, "https://acme.example.com"), [
    { id: ACME, server: "https://acme.example.com" },
  ]);
});

test("with several companies the shell names each by its host too, so none passes for another", () => {
  const north = { id: NORTH, server: "https://north.example.com" };
  assert.equal(shellLabel(north, "North Coffee", false), "North Coffee");
  assert.equal(shellLabel(north, "Acme", true), "Acme (north.example.com)");
  assert.equal(
    shellLabel(north, "acme.example.com\u202e", true),
    "acme.example.com (north.example.com)",
  );
  for (const name of [null, undefined, "\u200f", "north.example.com"])
    assert.equal(shellLabel(north, name, true), "north.example.com");
});

test("this computer's Novogent follows its installation to a new port, unless another company is there", () => {
  const both = withCompany(
    withCompany([], ACME, "http://localhost:5731"),
    NORTH,
    "https://north.example.com",
  );
  const local = markLocal(both, ACME);
  assert.deepEqual(
    followLocal(local, "http://localhost:5831").map((company) => company.server),
    ["http://localhost:5831", "https://north.example.com"],
  );
  assert.equal(followLocal(local, "https://north.example.com"), local);
  assert.equal(followLocal(both, "http://localhost:5831"), both, "an unmarked company stays");
});

test("only a local installation can open a workspace link on its own port", () => {
  const origin = "http://localhost:5831";
  const sibling = "http://ws-" + NORTH.replaceAll("-", "") + ".localhost:5831";
  const before = withCompany([], NORTH, sibling.replace(":5831", ":5832"));
  assert.deepEqual(followLocal(before, "https://north.example.com", [sibling]), [
    { id: NORTH, server: sibling },
  ]);
  assert.equal(followLocal(before, origin), before);
  assert.equal(workspaceLink(origin, sibling)?.origin, sibling);
  assert.equal(workspaceLink(origin, sibling + "/login#owner=one-use")?.origin, sibling);
  assert.equal(workspaceLink("https://north.example.com", sibling), null);
  assert.equal(workspaceLink(origin, sibling.replace(":5831", ":5832")), null);
  assert.equal(
    workspaceLink(origin, sibling.replace(".localhost", ".localhost.example.com")),
    null,
  );
  assert.equal(workspaceLink(origin, sibling + "/login?redirect=away"), null);
});

test("only the stored sessions of companies no longer in the app are removed", () => {
  const userData = mkdtempSync(join(tmpdir(), "novogent-desktop-partitions-"));
  try {
    const root = join(userData, "Partitions");
    for (const name of [`company-${ACME}`, `company-${NORTH}`, "company-notes", "other"])
      mkdirSync(join(root, name), { recursive: true });
    removeStrayPartitions(userData, [ACME]);
    assert.deepEqual(readdirSync(root).sort(), [`company-${ACME}`, "company-notes", "other"]);
    removeStrayPartitions(join(userData, "missing"), []);
  } finally {
    rmSync(userData, { recursive: true, force: true });
  }
});

test("the probe takes the first origin that serves Novogent's manifest, where it lands", async () => {
  const answers: Record<string, () => Response> = {
    "https://box.local/manifest.webmanifest": () => {
      throw new TypeError("refused");
    },
    "http://box.local/manifest.webmanifest": () =>
      Object.defineProperty(Response.json({ name: "Novogent" }), "url", {
        value: "http://box.local/manifest.webmanifest",
      }),
    "https://other.example.com/manifest.webmanifest": () => Response.json({ name: "Other" }),
  };
  const fetcher = async (url: string) => {
    const answer = answers[url];
    if (!answer) throw new TypeError("unreachable");
    return answer();
  };
  assert.deepEqual(await probeServer(["https://box.local", "http://box.local"], fetcher), {
    ok: true,
    origin: "http://box.local",
  });
  assert.deepEqual(await probeServer(["https://other.example.com"], fetcher), {
    ok: false,
    problem: "not-novogent",
  });
  assert.deepEqual(await probeServer(["https://nowhere.example.com"], fetcher), {
    ok: false,
    problem: "unreachable",
  });
});

test("icons are drawn in premultiplied BGRA, with a count badge up to 9+", () => {
  assert.equal(countLabel(3), "3");
  assert.equal(countLabel(12), "9+");
  const plain = trayIcon(32, 0);
  const counted = trayIcon(32, 4);
  assert.equal(plain.data.length, 32 * 32 * 4);
  assert.notDeepEqual(plain.data, counted.data, "a count changes the icon");
  for (const bitmap of [appIcon(64), badgeIcon(16, 7), counted]) {
    for (let at = 0; at < bitmap.data.length; at += 4) {
      const alpha = bitmap.data[at + 3] ?? 0;
      for (const channel of [0, 1, 2])
        assert.ok((bitmap.data[at + channel] ?? 0) <= alpha, "premultiplied");
    }
  }
  assert.equal(toHex(oklchToRgb(1, 0, 0)), "#ffffff");
  assert.equal(toHex(oklchToRgb(0, 0, 0)), "#000000");
});

test("the mark's eyes are cut out of its body", () => {
  const pixel = ({ data, width }: Bitmap, x: number, y: number) => [
    ...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
  ];
  // The app icon draws the mark's 64 box from 0.18 to 0.82: its point (32, 50) on the body lands
  // on pixel (32, 43) of 64, and (23, 36) in the left eye on pixel (26, 34).
  const icon = appIcon(64);
  const [r, g, b] = oklchToRgb(
    NOVOGENT_MARK.tileInk.l,
    NOVOGENT_MARK.tileInk.c,
    NOVOGENT_MARK.tileInk.h,
  );
  assert.deepEqual(pixel(icon, 32, 43), [b, g, r, 255], "the body is the tile's ink");
  assert.notDeepEqual(pixel(icon, 26, 34), [b, g, r, 255], "the eye shows the tile");
  const template = templateIcon(64);
  assert.equal(pixel(template, 32, 50)[3], 255, "the body is opaque");
  assert.equal(pixel(template, 23, 35)[3], 0, "the eye is clear for the system's tint");
  const [one, two] = [templateIcon(18, 2), templateIcon(36, 2)];
  assert.ok(one.width > one.height, "a count stands beside the mark");
  assert.deepEqual([two.width, two.height], [one.width * 2, 36], "both scales are one size");
});

test("a wake reaches the page only in one of its two shapes", () => {
  assert.equal(isWake({ reason: "resumed" }), true);
  assert.equal(isWake({ reason: "shown", awayMs: 16_000 }), true);
  assert.equal(isWake({ reason: "shown" }), false);
  assert.equal(isWake({ reason: "shown", awayMs: "16000" }), false);
  assert.equal(isWake({ reason: "slept" }), false);
  assert.equal(isWake(null), false);
});

test("every system keeps its own window buttons over the page's 52 px title bar, on the frame's black", () => {
  const mac = titleBarOptions("darwin");
  assert.equal(mac.titleBarStyle, "hidden");
  assert.deepEqual(mac.titleBarOverlay, { height: TITLE_BAR_HEIGHT });
  assert.deepEqual(mac.trafficLightPosition, { x: 18, y: 19 }, "centred in the row");
  for (const platform of ["win32", "linux"] as const) {
    const options = titleBarOptions(platform);
    assert.equal(options.titleBarStyle, "hidden");
    assert.equal(options.trafficLightPosition, undefined);
    assert.deepEqual(options.titleBarOverlay, {
      height: TITLE_BAR_HEIGHT,
      ...TITLE_BAR_COLORS,
    });
  }
  assert.equal(
    TITLE_BAR_COLORS.color,
    FRAME_GROUND,
    "the buttons sit on the main window's own ground, so no box shows before the page paints",
  );
  assert.match(TITLE_BAR_COLORS.symbolColor, /^#[0-9a-f]{6}$/);
  assert.notEqual(
    windowBackground(false),
    windowBackground(true),
    "a page's ground follows the theme",
  );

  assert.deepEqual(menuPointSchema.parse({ x: 1180.5, y: 40 }), { x: 1180.5, y: 40 });
  for (const point of [{ x: -1, y: 0 }, { x: Number.NaN, y: 0 }, { x: "10", y: 0 }, { x: 10 }])
    assert.equal(menuPointSchema.safeParse(point).success, false, JSON.stringify(point));
});
