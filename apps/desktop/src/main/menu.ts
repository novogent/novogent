import type { MenuItemConstructorOptions as Item } from "electron";

import { FLOW_TITLES, type InstallFlow } from "../shared/install.ts";
import { appName } from "./identity.ts";
import type { DesktopKey, Translate } from "./strings.ts";

export interface MenuActions {
  openHome(): void;
  openSettings(): void;
  quickChat(): void;
  showScreen(): void;
  addCompany(): void;
  changeServer(): void;
  removeCompany(): void;
  openCompany(id: string): void;
  about(): void;
  /** Checks for an update, or installs the one waiting. */
  updates(): void;
  /** Runs an installer flow for the Novogent on this computer. */
  runOnComputer(flow: InstallFlow): void;
}

/** A company in the app, as the Window menu lists it. */
export interface MenuCompany {
  id: string;
  label: string;
  /** The company in front, whose window the other menu items act on. */
  front: boolean;
}

export interface MenuOptions {
  platform: NodeJS.Platform;
  t: Translate;
  /** A development run: the developer tools are in the View menu. */
  dev: boolean;
  /** Every company in the app, in the order they were added. */
  companies: readonly MenuCompany[];
  quickChatAccelerator: string;
  showScreenAccelerator: string;
  /** Whether Novogent is installed on this computer, which the installer's record says. */
  installedHere: boolean;
  /** `install` while an update waits, `check` otherwise, null where this app cannot update. */
  update: "check" | "install" | null;
  actions: MenuActions;
}

/** Companies past the ninth are listed without a key. */
const COMPANY_KEYS = 9;

const separator: Item = { type: "separator" };

/**
 * The application menu in the person's language. Every label comes from the `desktop` group,
 * including the system roles, which Electron would otherwise show in English.
 */
export function menuTemplate({
  platform,
  t,
  dev,
  companies,
  quickChatAccelerator,
  showScreenAccelerator,
  installedHere,
  update,
  actions,
}: MenuOptions): Item[] {
  const mac = platform === "darwin";
  const front = companies.find((company) => company.front) ?? null;
  // A company's Novogent is in front, so its pages can open.
  const connected = front !== null;
  const settings: Item = {
    id: "settings",
    label: t("menu.settings"),
    accelerator: "CmdOrCtrl+,",
    enabled: connected,
    click: actions.openSettings,
  };
  const companyItems: Item[] = [
    { id: "add-company", label: t("menu.addCompany"), click: actions.addCompany },
    {
      id: "change-server",
      label: t("menu.changeServer"),
      enabled: connected,
      click: actions.changeServer,
    },
    {
      id: "remove-company",
      label: t("menu.removeCompany", { host: front?.label ?? "" }),
      visible: connected,
      click: actions.removeCompany,
    },
  ];
  // With two or more companies the Window menu switches between them, one key each.
  const switchItems: Item[] =
    companies.length > 1
      ? [
          separator,
          ...companies.map((company, index): Item => ({
            id: `company:${company.id}`,
            label: company.label,
            type: "radio",
            checked: company.front,
            ...(index < COMPANY_KEYS ? { accelerator: `CmdOrCtrl+${index + 1}` } : {}),
            click: () => actions.openCompany(company.id),
          })),
        ]
      : [];
  const quit: Item = { role: "quit", label: t("menu.quit") };
  const about: Item[] = [
    { id: "about", label: t("menu.about"), click: actions.about },
    ...(update
      ? [
          {
            id: "updates",
            label: t(update === "install" ? "menu.installUpdate" : "menu.checkForUpdates"),
            click: actions.updates,
          },
        ]
      : []),
  ];
  const flow = (each: InstallFlow, key: DesktopKey = `setup.${FLOW_TITLES[each]}`): Item => ({
    id: `computer:${each}`,
    label: t(key),
    click: () => actions.runOnComputer(each),
  });
  // The Novogent on this computer, run through the same installer as the `novogent` command.
  const computer: Item = {
    id: "computer",
    label: t("menu.computer"),
    submenu: installedHere
      ? [
          flow("status"),
          flow("start"),
          flow("stop"),
          flow("restart"),
          separator,
          flow("update"),
          flow("connect"),
          flow("rollback"),
          separator,
          flow("logs"),
          flow("doctor"),
          flow("repair"),
          separator,
          flow("onboard", "setup.flowReinstall"),
          flow("companion"),
          flow("uninstall"),
        ]
      : [flow("onboard"), flow("companion"), flow("doctor")],
  };

  const appMenu: Item[] = mac
    ? [
        {
          label: appName(!dev),
          submenu: [
            ...about,
            separator,
            settings,
            ...companyItems,
            computer,
            separator,
            { role: "services", label: t("menu.services") },
            separator,
            { role: "hide", label: t("menu.hide") },
            { role: "hideOthers", label: t("menu.hideOthers") },
            { role: "unhide", label: t("menu.showAll") },
            separator,
            quit,
          ],
        },
      ]
    : [];

  const file: Item = {
    label: t("menu.file"),
    submenu: mac
      ? [{ role: "close", label: t("menu.close") }]
      : [settings, separator, ...companyItems, computer, separator, quit],
  };

  const edit: Item = {
    label: t("menu.edit"),
    submenu: [
      { role: "undo", label: t("menu.undo") },
      { role: "redo", label: t("menu.redo") },
      separator,
      { role: "cut", label: t("menu.cut") },
      { role: "copy", label: t("menu.copy") },
      { role: "paste", label: t("menu.paste") },
      ...(mac ? [{ role: "pasteAndMatchStyle", label: t("menu.pasteAndMatchStyle") } as Item] : []),
      { role: "delete", label: t("menu.delete") },
      separator,
      { role: "selectAll", label: t("menu.selectAll") },
    ],
  };

  const view: Item = {
    label: t("menu.view"),
    submenu: [
      { role: "reload", label: t("menu.reload") },
      ...(dev ? [{ role: "toggleDevTools", label: t("menu.developerTools") } as Item] : []),
      separator,
      { role: "resetZoom", label: t("menu.actualSize") },
      { role: "zoomIn", label: t("menu.zoomIn") },
      { role: "zoomOut", label: t("menu.zoomOut") },
      separator,
      { role: "togglefullscreen", label: t("menu.fullScreen") },
    ],
  };

  const go: Item = {
    label: t("menu.go"),
    submenu: [
      { id: "home", label: t("menu.home"), enabled: connected, click: actions.openHome },
      {
        id: "quick-chat",
        label: t("menu.quickChat"),
        accelerator: quickChatAccelerator,
        // The same keys are a global shortcut; the menu only shows them.
        registerAccelerator: false,
        enabled: connected,
        click: actions.quickChat,
      },
      {
        id: "show-screen",
        label: t("screen.show"),
        accelerator: showScreenAccelerator,
        registerAccelerator: false,
        enabled: connected,
        click: actions.showScreen,
      },
    ],
  };

  const window: Item = {
    label: t("menu.window"),
    // On a Mac this marks the menu that lists the app's windows.
    ...(mac ? { role: "window" as const } : {}),
    submenu: mac
      ? [
          { role: "minimize", label: t("menu.minimize") },
          { role: "zoom", label: t("menu.zoom") },
          separator,
          { role: "front", label: t("menu.front") },
          ...switchItems,
        ]
      : [
          { role: "minimize", label: t("menu.minimize") },
          { role: "close", label: t("menu.close") },
          ...switchItems,
        ],
  };

  const help: Item[] = mac
    ? []
    : [
        {
          label: t("menu.help"),
          submenu: about,
        },
      ];

  return [...appMenu, file, edit, view, go, window, ...help];
}
