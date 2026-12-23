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
  unlock(): void;
  quit(): void;
}

/** The Bots that need the person in every company: the tray icon's and the badge's number. */
export function trayCount(companies: readonly TrayCompany[]): number {
  return companies.reduce((sum, company) => sum + attentionCount(company.attention), 0);
}

/** The tray's hover text: what waits, or the app's name when nothing does. */
export function trayTooltip(companies: readonly TrayCompany[], t: Translate, name: string): string {
  const count = trayCount(companies);
  return count > 0 ? t("tray.count", { count }) : name;
}

/**
 * The tray menu: how many Bots need the person, each of them with what it needs or its last
 * line (a click opens its chat), then opening Novogent, quick chat with the main Bot of the
 * company in front and quit. With several companies each company's Bots sit under its name and
 * each company gets its own "Open" item. Locked, it names nobody and offers to unlock.
 */
export function trayTemplate(options: {
  companies: readonly TrayCompany[];
  /** The company in front, whose main Bot quick chat opens; null before the first company. */
  front: string | null;
  t: Translate;
  quickChatAccelerator: string;
  locked: boolean;
  actions: TrayActions;
}): Item[] {
  const { companies, front, t, quickChatAccelerator, locked, actions } = options;
  const several = companies.length > 1;
  const count = trayCount(companies);
  const attention: Item = {
    id: "attention",
    label: count > 0 ? t("tray.count", { count }) : t("tray.nothing"),
    enabled: false,
  };
  const quit: Item = { id: "quit", label: t("menu.quit"), click: actions.quit };
  if (locked)
    return [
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
    { type: "separator" },
    quit,
  ];
}
