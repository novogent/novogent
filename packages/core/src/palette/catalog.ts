import { TEXT_SIZES, THEMES, type TextSize, type Theme } from "../settings/preferences.ts";
import { PALETTE_PLACES, type PaletteNeed, type PalettePage } from "./places.ts";
import { rankPrepared, type Prepared, type Rankable, type Ranked } from "./rank.ts";
import { PALETTE_SETTINGS, type PaletteSetting } from "./settings.ts";

/**
 * What the search and command palette offers: the places it opens and the commands it runs, as data
 * every client renders in its own words. A new kind of result (groups, tasks) is a section here, a
 * target the client knows how to open, and its entries from the client's source.
 */

/** The palette's sections, in the order it shows them. */
export const PALETTE_SECTIONS = [
  "recent",
  "suggested",
  "bots",
  "topics",
  "pages",
  "settings",
  "commands",
  "routines",
  "messages",
] as const;
export type PaletteSection = (typeof PALETTE_SECTIONS)[number];

/** A Bot's own screens besides its chat. */
export const BOT_SCREENS = [
  "about",
  "following",
  "routines",
  "newRoutine",
  "memory",
  "abilities",
  "connections",
  "passwords",
  "mail",
  "meetings",
  "conversations",
] as const;
export type BotScreen = (typeof BOT_SCREENS)[number];

/** The right a Bot's screen asks for; its page opens for whoever sees the Bot. */
const SCREEN_NEEDS: Record<Exclude<BotScreen, "about">, "see" | "assign" | "manage" | "owner"> = {
  following: "see",
  routines: "assign",
  newRoutine: "assign",
  memory: "owner",
  abilities: "manage",
  connections: "manage",
  passwords: "manage",
  mail: "assign",
  meetings: "assign",
  conversations: "owner",
};

/** What choosing an entry does. */
export type PaletteTarget =
  | { kind: "page"; page: PalettePage }
  /** One setting, on its own row of its page. */
  | { kind: "setting"; setting: PaletteSetting }
  /** A Bot's chat, its Bot Chat or `topic`; `seek` opens it on a found passage (see `seekParam`). */
  | { kind: "chat"; botId: string; topic?: string; seek?: string }
  | { kind: "botScreen"; botId: string; screen: BotScreen }
  | { kind: "routine"; botId: string; routineId: string }
  /** Opens Give a task, for any Bot or the main one to hand on. */
  | { kind: "giveTask" }
  | { kind: "newBot" }
  | { kind: "editMenu" }
  /** Takes the page rail and the list of chats out of sight, or brings them back. */
  | { kind: "columns"; hidden: boolean }
  /** Stops the reply the Bot is writing in its chat, and declines what it waits on there. */
  | { kind: "stop"; botId: string }
  | { kind: "theme"; theme: Theme }
  | { kind: "textSize"; size: TextSize }
  | { kind: "language"; language: string }
  | { kind: "shortcuts" }
  | { kind: "signOut" }
  /** Asks a section's source again after it failed. */
  | { kind: "retry"; section: PaletteSection };

/** What a page or command does; Bots, routines and passages come from the client's sources. */
export type CommandTarget = Exclude<PaletteTarget, { kind: "chat" | "routine" | "retry" }>;

/** One page or command the palette offers, before the client puts it in words. */
export interface PaletteCommand {
  id: string;
  section: "pages" | "settings" | "commands";
  target: CommandTarget;
  /** The name of the Bot it acts on, for its words. */
  botName?: string;
  /** The choice in use now (a theme, a text size, a language). */
  current?: boolean;
  /** Its place among the suggestions shown before anything is typed. */
  suggested?: number;
  boost?: number;
}

export interface PaletteBot {
  id: string;
  name: string;
  chatBusy: boolean;
  /** What the person may do with it; a screen they may not open is left out. */
  can: { message: boolean; assign: boolean; manage: boolean };
}

export interface PaletteCatalogInput {
  /** The Bots in roster order. `chatBusy`: its chat has a reply or a question open. */
  bots: readonly PaletteBot[];
  /** The Bot whose chat or page is open; its commands rank first. */
  currentBotId: string | null;
  superadmin: boolean;
  /** What the person may do in the company; an owner may do both. */
  canMake: boolean;
  canInvite: boolean;
  /** A device with a keyboard and a fine pointer: keyboard shortcut help is offered. */
  keyboard: boolean;
  /** Whether the wide frame's columns are hidden; missing where there are none. */
  columnsHidden?: boolean;
  /** Pages and screens of a Bot this client does not have. */
  lacks?: readonly (PalettePage | BotScreen)[];
  theme: Theme;
  /** Missing where the text's size is the device's own setting. */
  textSize?: TextSize;
  language: string;
  languages: readonly string[];
}

/** Ranks the Bot on screen above every other Bot's matching command. */
const HERE = 12;
/** Ranks Stop above the Bot's screens, whose titles start with its name and so score up to 30 more. */
const STOP = 32;

/** Every page and command, for this person on this device. */
export function paletteCatalog(input: PaletteCatalogInput): PaletteCommand[] {
  const items: PaletteCommand[] = [];
  const current = input.bots.find((bot) => bot.id === input.currentBotId) ?? null;
  let order = 0;
  const next = () => order++;

  if (current?.chatBusy && current.can.message) {
    items.push(stopItem(current, next()));
  }
  if (current) {
    items.push(botItem(current, "about", next()));
    if (opens(current, "routines")) items.push(botItem(current, "routines", next()));
  }
  items.push({
    id: "give-task",
    section: "commands",
    target: { kind: "giveTask" },
    suggested: next(),
  });
  if (input.canMake)
    items.push({
      id: "new-bot",
      section: "commands",
      target: { kind: "newBot" },
      suggested: next(),
    });
  items.push({ id: "edit-menu", section: "commands", target: { kind: "editMenu" } });
  if (input.columnsHidden !== undefined)
    items.push({
      id: "columns",
      section: "commands",
      target: { kind: "columns", hidden: !input.columnsHidden },
    });
  const has = (need: PaletteNeed | undefined) =>
    need === undefined || (need === "owner" ? input.superadmin : input.canInvite);
  for (const { page, needs } of PALETTE_PLACES) {
    if (!has(needs) || input.lacks?.includes(page)) continue;
    items.push({
      id: `page:${page}`,
      section: "pages",
      target: { kind: "page", page },
      ...(page === "menu.routines" || page === "settings" ? { suggested: next() } : {}),
    });
  }
  for (const { setting, needs, wide } of PALETTE_SETTINGS) {
    if (!has(needs) || (wide && input.columnsHidden === undefined)) continue;
    items.push({
      id: `setting:${setting}`,
      section: "settings",
      target: { kind: "setting", setting },
    });
  }
  if (input.keyboard) {
    items.push({
      id: "shortcuts",
      section: "commands",
      target: { kind: "shortcuts" },
      suggested: next(),
    });
  }
  for (const bot of input.bots) {
    if (bot.id === current?.id) continue;
    if (bot.chatBusy && bot.can.message) items.push(stopItem(bot));
    items.push(botItem(bot, "about"));
    if (opens(bot, "routines")) items.push(botItem(bot, "routines"));
  }
  for (const bot of input.bots) {
    for (const screen of BOT_SCREENS) {
      if (screen === "about" || screen === "routines" || !opens(bot, screen)) continue;
      if (input.lacks?.includes(screen)) continue;
      items.push(botItem(bot, screen, undefined, bot.id === current?.id));
    }
  }
  for (const theme of THEMES) {
    items.push({
      id: `theme:${theme}`,
      section: "commands",
      target: { kind: "theme", theme },
      current: theme === input.theme,
    });
  }
  for (const size of input.textSize ? TEXT_SIZES : []) {
    items.push({
      id: `text-size:${size}`,
      section: "commands",
      target: { kind: "textSize", size },
      current: size === input.textSize,
    });
  }
  for (const language of input.languages) {
    items.push({
      id: `language:${language}`,
      section: "commands",
      target: { kind: "language", language },
      current: language === input.language,
    });
  }
  items.push({ id: "sign-out", section: "commands", target: { kind: "signOut" } });
  return items;

  function opens(bot: PaletteBot, screen: Exclude<BotScreen, "about">): boolean {
    const need = SCREEN_NEEDS[screen];
    if (need === "see") return true;
    return need === "owner" ? input.superadmin : bot.can[need];
  }

  function botItem(
    bot: { id: string; name: string },
    screen: BotScreen,
    suggested?: number,
    here = suggested !== undefined,
  ): PaletteCommand {
    return {
      id: `bot:${bot.id}:${screen}`,
      section: "commands",
      target: { kind: "botScreen", botId: bot.id, screen },
      botName: bot.name,
      ...(suggested === undefined ? {} : { suggested }),
      ...(here ? { boost: HERE } : {}),
    };
  }

  function stopItem(bot: { id: string; name: string }, suggested?: number): PaletteCommand {
    return {
      id: `stop:${bot.id}`,
      section: "commands",
      target: { kind: "stop", botId: bot.id },
      botName: bot.name,
      ...(suggested === undefined ? { boost: STOP } : { suggested, boost: HERE + STOP }),
    };
  }
}

/** An entry in words, ready to rank: a command, a Bot, a topic, a routine or a found passage. */
export interface PaletteEntry extends Rankable {
  id: string;
  section: Exclude<PaletteSection, "recent" | "suggested">;
  suggested?: number;
  /** Already matched by the server (passages): shown as given, in its order. */
  found?: boolean;
}

/** How many entries each section shows for a query. */
export const PALETTE_LIMITS: Readonly<Record<PaletteSection, number>> = {
  recent: 5,
  suggested: 6,
  bots: 5,
  topics: 6,
  pages: 5,
  settings: 5,
  commands: 6,
  routines: 5,
  // Up to three of a chat, so several chats fit.
  messages: 24,
};

export interface PaletteResultSection<E> {
  section: PaletteSection;
  items: Ranked<E>[];
}

const plain = <E>(entry: E): Ranked<E> => ({ entry, score: 0, marks: [] });

/**
 * The sections the palette shows. With nothing typed: the recently opened entries (or, before
 * anything was opened, the first Bots) and the suggestions. With a query: each section's best
 * matches, and the passages the server found as it found them.
 */
export function paletteResults<E extends PaletteEntry>(
  prepared: readonly Prepared<E>[],
  query: string,
  recents: readonly string[],
): PaletteResultSection<E>[] {
  const sections: PaletteResultSection<E>[] = [];
  const add = (section: PaletteSection, items: Ranked<E>[]) => {
    if (items.length > 0)
      sections.push({ section, items: items.slice(0, PALETTE_LIMITS[section]) });
  };

  if (query.trim() === "") {
    const byId = new Map(prepared.map((item) => [item.entry.id, item.entry]));
    const recent = recents.flatMap((id) => {
      const entry = byId.get(id);
      return entry ? [plain(entry)] : [];
    });
    if (recent.length > 0) add("recent", recent);
    else
      add(
        "bots",
        prepared.filter((item) => item.entry.section === "bots").map((item) => plain(item.entry)),
      );
    const shown = new Set(recent.map((item) => item.entry.id));
    add(
      "suggested",
      prepared
        .map((item) => item.entry)
        .filter((entry) => entry.suggested !== undefined && !shown.has(entry.id))
        .sort((a, b) => (a.suggested ?? 0) - (b.suggested ?? 0))
        .map(plain),
    );
    return sections;
  }

  const ranked = rankPrepared(
    prepared.filter((item) => !item.entry.found),
    query,
  );
  for (const section of PALETTE_SECTIONS) {
    if (section === "recent" || section === "suggested") continue;
    if (section === "messages") {
      add(
        section,
        prepared
          .filter((item) => item.entry.found && item.entry.section === section)
          .map((item) => plain(item.entry)),
      );
    } else {
      add(
        section,
        ranked.filter((item) => item.entry.section === section),
      );
    }
  }
  return sections;
}

/** The entry to keep highlighted after the list changed: the same one while it is there, else the first. */
export function paletteKeep(ids: readonly string[], active: string | null): string | null {
  if (active !== null && ids.includes(active)) return active;
  return ids[0] ?? null;
}

/** The entry above or below the highlighted one, wrapping at either end. */
export function paletteMove(
  ids: readonly string[],
  active: string | null,
  step: 1 | -1,
): string | null {
  if (ids.length === 0) return null;
  const at = active === null ? -1 : ids.indexOf(active);
  if (at < 0) return (step > 0 ? ids[0] : ids.at(-1)) ?? null;
  return ids[(at + step + ids.length) % ids.length] ?? null;
}

/** Where this device keeps what was opened from the palette, newest first. */
export const PALETTE_RECENT_KEY = "novogent:palette-recent";
const RECENT_KEPT = 12;

export function readPaletteRecents(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed
          .filter((id): id is string => typeof id === "string" && id.length <= 300)
          .slice(0, RECENT_KEPT)
      : [];
  } catch {
    return [];
  }
}

/** `id` first, without its earlier place, keeping the newest twelve. */
export function addPaletteRecent(recents: readonly string[], id: string): string[] {
  return [id, ...recents.filter((each) => each !== id)].slice(0, RECENT_KEPT);
}
