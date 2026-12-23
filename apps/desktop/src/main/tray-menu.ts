import type { MenuItemConstructorOptions as Item } from "electron";

import { attentionCount, attentionItems, type Attention } from "./attention.ts";
import type { Translate } from "./strings.ts";

/** How many Bots the tray lists by name, across companies, before it folds the rest into "N more". */
export const TRAY_BOTS = 8;

/** A company in the app with what waits there, as its page last reported. */
export interface TrayCompany {
  id: string;
  /** The company's host, as menus name it. */
  label: string;
  attention: Attention;
}

export interface TrayActions {
  openBot(companyId: string, botId: string, topic?: string | null): void;
  /** Brings a company's window forward; null is the one in front (or the address page). */
  open(companyId: string | null): void;
  quickChat(): void;
  /** Opens the app's own window about Bots on this computer; null where none can work here. */
  computer: (() => void) | null;
  /** Ends everything Bots run on this computer. */
  stopWork(): void;
  unlock(): void;
  quit(): void;
}

/** The Bots that need the person in every company: the tray icon's and the badge's number. */
export function trayCount(companies: readonly TrayCompany[]): number {
  return companies.reduce((sum, company) => sum + attentionCount(company.attention), 0);
}

/** The tray's hover text: what Bots run here and what waits, or the app's name for neither. */
export function trayTooltip(
  companies: readonly TrayCompany[],
  t: Translate,
  name: string,
  working = 0,
): string {
  const count = trayCount(companies);
  const parts = [
    ...(working > 0 ? [t("tray.working", { count: working })] : []),
    ...(count > 0 ? [t("tray.count", { count })] : []),
  ];
  return parts.length > 0 ? parts.join("\n") : name;
}

/**
 * The tray menu: how many Bots need the person, each of them with what it needs or its last
 * line (a click opens its chat), then opening Novogent, quick chat with the main Bot of the
 * company in front and quit. With several companies each company's Bots sit under its name and
 * each company gets its own "Open" item. Locked, it names nobody and offers to unlock. While a Bot
 * runs a command on this computer the menu says so first and ends it, locked or not.
 */
export function trayTemplate(options: {
  companies: readonly TrayCompany[];
  /** The company in front, whose main Bot quick chat opens; null before the first company. */
  front: string | null;
  t: Translate;
  quickChatAccelerator: string;
  locked: boolean;
  /** How many commands Bots run on this computer now. */
  working?: number;
  actions: TrayActions;
}): Item[] {
  const { companies, front, t, quickChatAccelerator, locked, working = 0, actions } = options;
  const several = companies.length > 1;
  const count = trayCount(companies);
  const attention: Item = {
    id: "attention",
    label: count > 0 ? t("tray.count", { count }) : t("tray.nothing"),
    enabled: false,
  };
  const work: Item[] =
    working > 0
      ? [
          { id: "working", label: t("tray.working", { count: working }), enabled: false },
          { id: "stop-work", label: t("work.stop"), click: actions.stopWork },
          { type: "separator" },
        ]
      : [];
  const quit: Item = { id: "quit", label: t("menu.quit"), click: actions.quit };
  if (locked)
    return [
      ...work,
      attention,
      { type: "separator" },
      { id: "unlock", label: t("lock.unlock"), click: actions.unlock },
      { type: "separator" },
      quit,
    ];
  const quickBot = companies.find((company) => company.id === front)?.attention.quickChat ?? null;

  let room = TRAY_BOTS;
  const bots: Item[] = [];
  for (const company of companies) {
    const items = attentionItems(company.attention);
    if (items.length === 0) continue;
    const listed = items.slice(0, room);
    room -= listed.length;
    const rest = items.length - listed.length;
    if (several) bots.push({ id: `company:${company.id}`, label: company.label, enabled: false });
    for (const item of listed) {
      bots.push({
        id: `bot:${company.id}:${item.id}`,
        label: item.line ? t("tray.line", { name: item.name, line: item.line }) : item.name,
        click: () => actions.openBot(company.id, item.id, item.topic),
      });
    }
    if (rest > 0) {
      bots.push({
        id: `more:${company.id}`,
        label: t("tray.more", { count: rest }),
        click: () => actions.open(company.id),
      });
    }
  }

  const open: Item[] = several
    ? companies.map((company): Item => ({
        id: `open:${company.id}`,
        label: t("tray.openCompany", { host: company.label }),
        click: () => actions.open(company.id),
      }))
    : [{ id: "open", label: t("tray.open"), click: () => actions.open(front) }];

  return [
    ...work,
    attention,
    ...bots,
    { type: "separator" },
    ...open,
    {
      id: "quick-chat",
      label: quickBot ? t("tray.quickChat", { name: quickBot.name }) : t("menu.quickChat"),
      accelerator: quickChatAccelerator,
      registerAccelerator: false,
      enabled: front !== null,
      click: actions.quickChat,
    },
    ...(actions.computer
      ? [{ id: "computer", label: t("tray.computer"), click: actions.computer }]
      : []),
    { type: "separator" },
    quit,
  ];
}
