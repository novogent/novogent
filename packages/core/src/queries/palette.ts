import type { SnippetPart } from "@novogent/api/schemas/roster";
import { useTranslation } from "@novogent/i18n";
import { type BotFaceState, hueForBot } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  type BotScreen,
  PALETTE_SECTIONS,
  type PaletteCommand,
  type PaletteEntry,
  type PaletteSection,
  type PaletteTarget,
  paletteCatalog,
  paletteResults,
} from "../palette/catalog.ts";
import { paletteFiltered, type PaletteFilter, paletteSearchInput } from "../palette/filter.ts";
import { SHORTCUT_KEYS } from "../palette/keys.ts";
import { palettePlace, PALETTE_PLACES, type PalettePage } from "../palette/places.ts";
import { type Prepared, prepareRankable, type Ranked } from "../palette/rank.ts";
import { seekParam } from "../palette/seek.ts";
import { paletteSetting } from "../palette/settings.ts";
import { MESSAGE_SEARCH_MIN, type RosterState } from "../react/use-roster.ts";
import { homeRosterRow, type RosterRow } from "../roster.ts";
import { type MachineText, rosterWords } from "../roster-words.ts";
import { routineKey } from "../routines/groups.ts";
import { describeSchedule, type Say } from "../routines/words.ts";
import { interfaceLanguageChoices, type TextSize, type Theme } from "../settings/preferences.ts";
import { languageName } from "../voice/speech-language.ts";
import { useApi } from "./api.ts";
import { NAMELESS_BOT } from "./bot-name.ts";
import { useTopicName } from "./topic-actions.ts";

/**
 * What a row draws before its words: a Bot's face, or the icon each client has for the row's target,
 * in a Bot's hue when it acts on one.
 */
export type PaletteLead =
  | { kind: "face"; botId: string; hue: number; state: BotFaceState }
  | { kind: "icon"; hue: number | null };

/** One row of the palette, in words, with what choosing it does. */
export interface PaletteRow extends PaletteEntry {
  target: PaletteTarget;
  lead: PaletteLead;
  machine?: MachineText;
  /** The choice in use now: a tick instead of a shortcut. */
  current?: boolean;
  /** The combination that also runs it, shown on devices with a keyboard. */
  keys?: string;
  /** The drawing of the icon the topic it opens was given, before its name. */
  iconMask?: string | undefined;
  /** When the topic it opens last moved, or when the found passage was written. */
  time?: string | null;
  /** A found passage, its searched words marked, with the name of the chat it is in. */
  passage?: {
    chat: string;
    from: "you" | "bot" | "unknown";
    parts: SnippetPart[];
  };
}

/** How a section's source stands, for its own loading and error row. */
export type PaletteSourceState = "ready" | "loading" | "failed";

/** The Bot Chat has a reply or a question open, so Stop means something. */
const chatBusy = (row: RosterRow) =>
  row.subtitle.kind === "activity" || row.subtitle.kind === "ask";

/** The query the server is asked once typing pauses. */
function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * Every entry the palette can show for `query`, folded for ranking, and how each searched source
 * stands. Pages, commands and Bots are known at once; routines come from `routines.all` and
 * topics and passages from `roster.search`, whose loading and error state the messages show. With
 * a filter on, only what the server found by it is left.
 */
export function usePaletteEntries({
  open,
  query,
  filter,
  roster,
  selectedId,
  machines,
  theme,
  textSize,
  language,
  keyboard,
  columnsHidden,
  lacks,
}: {
  open: boolean;
  query: string;
  /** Who wrote the messages, with which Bot and when; missing where a client offers no filters. */
  filter?: PaletteFilter;
  roster: RosterState;
  /** The Bot whose chat or page is open. */
  selectedId: string | null;
  machines: ReadonlyMap<string, MachineText>;
  theme: Theme;
  /** Missing where the text's size is the device's own setting. */
  textSize?: TextSize;
  language: string;
  keyboard: boolean;
  /** Whether the wide frame's columns are hidden; missing where there are none. */
  columnsHidden?: boolean;
  /** Pages and screens of a Bot this client does not have. */
  lacks?: readonly (PalettePage | BotScreen)[];
}) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const spoken = i18n.language;
  const words = useMemo(
    () => rosterWords((key, values) => t(key, values ?? {}), spoken),
    [t, spoken],
  );
  const chatName = useTopicName();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const trimmed = query.trim();

  const routines = useQuery({
    ...orpc.routines.all.queryOptions(),
    enabled: open,
    staleTime: 30_000,
    retry: false,
    meta: { ownErrorState: true },
  });

  const settled = useSettled(trimmed, 250);
  const searchable = settled.length >= MESSAGE_SEARCH_MIN;
  const messages = useQuery({
    ...orpc.roster.search.queryOptions({
      input: filter
        ? paletteSearchInput(settled, filter, roster.now, language)
        : { query: settled },
    }),
    enabled: open && searchable,
    staleTime: 15_000,
    retry: false,
    meta: { ownErrorState: true },
  });

  const rows = roster.rows;
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);

  const commandEntries = useMemo(() => {
    const catalog = paletteCatalog({
      bots: rows.map((row) => ({
        id: row.id,
        name: row.bot.name,
        chatBusy: chatBusy(row),
        can: row.can,
      })),
      currentBotId: selectedId,
      superadmin: access.data?.superadmin === true,
      canMake: access.data?.permissions.makeBots === true,
      canInvite: access.data?.permissions.invite === true,
      keyboard,
      ...(columnsHidden === undefined ? {} : { columnsHidden }),
      ...(lacks ? { lacks } : {}),
      theme,
      ...(textSize ? { textSize } : {}),
      language,
      languages: interfaceLanguageChoices(language).map((choice) => choice.language),
    });
    return catalog.map((item) => commandEntry(item));

    function commandEntry(item: PaletteCommand): PaletteRow {
      const target = item.target;
      const row = "botId" in target ? byId.get(target.botId) : undefined;
      const base = {
        id: item.id,
        section: item.section,
        target,
        lead: { kind: "icon", hue: row ? hueForBot(row.bot) : null },
        ...(item.suggested === undefined ? {} : { suggested: item.suggested }),
        ...(item.boost === undefined ? {} : { boost: item.boost }),
        ...(item.current ? { current: true } : {}),
      } as const;
      const name = item.botName ?? "";
      switch (target.kind) {
        case "page": {
          const place = palettePlace(target.page);
          return {
            ...base,
            title: t(place.label),
            ...(place.in ? { subtitle: t(place.in) } : {}),
            keywords: t(`palette.pageWords.${target.page}`),
          };
        }
        case "setting": {
          const setting = paletteSetting(target.setting);
          const page = PALETTE_PLACES.find((place) => place.to === setting.to);
          return {
            ...base,
            title: t(setting.label),
            ...(page ? { subtitle: t(page.label) } : {}),
            keywords: t(`palette.settingWords.${target.setting}`),
          };
        }
        case "botScreen":
          return {
            ...base,
            title: t(`palette.botScreens.${target.screen}`, { name }),
            keywords: t(`palette.botScreenWords.${target.screen}`),
          };
        case "stop":
          return {
            ...base,
            title: t("palette.commands.stop", { name }),
            subtitle: t("palette.commands.stopDetail"),
            keywords: t("palette.commands.stopWords"),
          };
        case "giveTask":
          return {
            ...base,
            title: t("palette.commands.giveTask"),
            keywords: t("palette.commands.giveTaskWords"),
          };
        case "newBot":
          return {
            ...base,
            title: t("palette.commands.newBot"),
            keywords: t("palette.commands.newBotWords"),
            keys: "mod+n",
          };
        case "editMenu":
          return {
            ...base,
            title: t("menuEditor.title"),
            keywords: t("palette.commands.editMenuWords"),
          };
        case "columns":
          return {
            ...base,
            title: t(target.hidden ? "shell.columns.hide" : "shell.columns.show"),
            keywords: t("palette.commands.columnsWords"),
            keys: SHORTCUT_KEYS.hideColumns,
          };
        case "shortcuts":
          return {
            ...base,
            title: t("palette.commands.shortcuts"),
            keywords: t("palette.commands.shortcutsWords"),
            keys: "mod+/",
          };
        case "signOut":
          return {
            ...base,
            title: t("palette.commands.signOut"),
            keywords: t("palette.commands.signOutWords"),
          };
        case "theme":
          return {
            ...base,
            title: t(`palette.theme.${target.theme}`),
            subtitle: t("settings.appearance.theme"),
            keywords: t("palette.theme.words"),
          };
        case "textSize":
          return {
            ...base,
            title: t(`settings.appearance.${target.size}`),
            subtitle: t("settings.appearance.textSize"),
            keywords: t("palette.textSizeWords"),
          };
        case "language":
          return {
            ...base,
            title: languageName(target.language, target.language),
            subtitle: t("settings.language.title"),
            keywords: t("palette.languageWords"),
          };
      }
    }
  }, [
    rows,
    byId,
    selectedId,
    access.data,
    keyboard,
    columnsHidden,
    lacks,
    theme,
    textSize,
    language,
    t,
  ]);

  const botEntries = useMemo(
    (): PaletteRow[] =>
      rows.map((row) => ({
        id: `chat:${row.id}`,
        section: "bots",
        title: row.bot.name,
        subtitle: row.bot.description || (row.bot.isDefault ? t("palette.mainBot") : ""),
        target: { kind: "chat", botId: row.id },
        lead: { kind: "face", botId: row.id, hue: hueForBot(row.bot), state: row.face },
      })),
    [rows, t],
  );

  const routineEntries = useMemo((): PaletteRow[] => {
    const say: Say = (key, values) => (values ? t(key, values) : t(key));
    return (routines.data?.routines ?? []).flatMap((routine) => {
      const row = byId.get(routine.botId);
      if (!row) return [];
      const when =
        routine.status === "paused"
          ? t("palette.routine.paused")
          : routine.status === "done"
            ? t("palette.routine.done")
            : describeSchedule(routine, { say, locale: language });
      return [
        {
          id: `routine:${routineKey(routine.botId, routine.id)}`,
          section: "routines",
          title: routine.name,
          subtitle: t("palette.routine.line", { bot: row.bot.name, when }),
          // The instruction finds a routine by what it does; its start says enough.
          keywords: routine.instruction.slice(0, 400),
          target: { kind: "routine", botId: routine.botId, routineId: routine.id },
          lead: { kind: "face", botId: row.id, hue: hueForBot(row.bot), state: "idle" },
        },
      ];
    });
  }, [routines.data, byId, t, language]);

  const current = searchable && trimmed === settled && messages.isSuccess;
  const filtered =
    filter !== undefined && paletteFiltered(filter) && trimmed.length >= MESSAGE_SEARCH_MIN;
  // The filters come once unfiltered words find a message, and stay while the person types on.
  const [found, setFound] = useState(false);
  const has = (messages.data?.matches.length ?? 0) > 0;
  if (current && !filtered && found !== has) setFound(has);
  const messageEntries = useMemo((): PaletteRow[] => {
    if (!current) return [];
    const passages = new Map<string, number>();
    return (messages.data?.matches ?? []).flatMap((match) => {
      const row = byId.get(match.botId);
      if (!row) return [];
      const chat = match.topic
        ? `message:${match.botId}:${match.topic.id}`
        : `message:${match.botId}`;
      const nth = (passages.get(chat) ?? 0) + 1;
      passages.set(chat, nth);
      return [
        {
          id: nth === 1 ? chat : `${chat}#${nth}`,
          section: "messages",
          found: true,
          title: row.bot.name,
          target: {
            kind: "chat",
            botId: match.botId,
            topic: match.topic?.id,
            seek: seekParam(match),
          },
          lead: { kind: "face", botId: row.id, hue: hueForBot(row.bot), state: row.face },
          passage: {
            chat: chatName(match.topic),
            from: match.from,
            parts: match.parts,
          },
          time: match.at === null ? null : words.time(match.at, roster.now),
        },
      ];
    });
  }, [current, messages.data, byId, words, roster.now, chatName]);

  const topicEntries = useMemo((): PaletteRow[] => {
    if (!current) return [];
    return (messages.data?.topics ?? []).flatMap(({ botId, topic, archived, at }) => {
      const row = byId.get(botId);
      if (!row) return [];
      return [
        {
          id: `topic:${botId}:${topic.id}`,
          section: "topics",
          title: topic.title,
          subtitle: archived ? t("palette.archivedTopic", { bot: row.bot.name }) : row.bot.name,
          target: { kind: "chat", botId, topic: topic.id },
          lead: { kind: "face", botId, hue: hueForBot(row.bot), state: row.face },
          iconMask: topic.icon?.mask,
          time: at === null ? null : words.time(at, roster.now),
        },
      ];
    });
  }, [current, messages.data, byId, words, roster.now, t]);

  const entries = useMemo((): PaletteRow[] => {
    const all = filtered
      ? [...topicEntries, ...messageEntries]
      : [...botEntries, ...topicEntries, ...commandEntries, ...routineEntries, ...messageEntries];
    if (!machines.size) return all;
    return all.map((entry) => {
      if (!("botId" in entry.target)) return entry;
      const machine = machines.get(entry.target.botId);
      if (!machine) return entry;
      return {
        ...entry,
        machine,
        keywords: [entry.keywords, machine.label].filter(Boolean).join(" "),
      };
    });
  }, [
    filtered,
    botEntries,
    topicEntries,
    commandEntries,
    routineEntries,
    messageEntries,
    machines,
  ]);
  const prepared = useMemo(() => prepareRankable(entries), [entries]);

  const messageState: PaletteSourceState =
    trimmed.length < MESSAGE_SEARCH_MIN
      ? "ready"
      : trimmed !== settled || messages.isPending || messages.isFetching
        ? "loading"
        : messages.isError
          ? "failed"
          : "ready";
  const botState: PaletteSourceState =
    roster.status === "loading"
      ? "loading"
      : roster.status === "unreachable" && rows.length === 0
        ? "failed"
        : "ready";
  const routineState: PaletteSourceState = !trimmed
    ? "ready"
    : routines.isError && !routines.data
      ? "failed"
      : routines.isPending
        ? "loading"
        : "ready";
  const states: Partial<Record<PaletteSection, PaletteSourceState>> = filtered
    ? { messages: messageState }
    : { bots: botState, routines: routineState, messages: messageState };

  const partial: Partial<Record<PaletteSection, string>> = {};
  if (current && messages.data?.partial) partial.messages = t("palette.partial");
  if (!filtered && trimmed && routines.data?.offline.length)
    partial.routines = t("palette.partialRoutines");

  const main = homeRosterRow(rows, roster.primaryId);

  return {
    prepared,
    states,
    partial,
    /** Whether to offer the filters: messages were found, or a filter is on. */
    filterable: trimmed.length >= MESSAGE_SEARCH_MIN && (found || filtered),
    /** The person's main Bot and the question to put in its chat, once a search found nothing. */
    ask: main
      ? {
          botId: main.id,
          name: main.bot.name,
          text: t("palette.askText", { query: trimmed }),
        }
      : null,
    retry: (section: PaletteSection) => {
      if (section === "bots") roster.retry();
      else if (section === "routines") void routines.refetch();
      else if (section === "messages") void messages.refetch();
    },
  };
}

/** One section as the palette shows it: its rows and how its source stands. */
export interface PaletteViewSection {
  section: PaletteSection;
  items: Ranked<PaletteRow>[];
  state: PaletteSourceState;
}

/** The results in the order they are read, and what the palette says beside them. */
export function usePaletteView({
  prepared,
  states,
  partial,
  query,
  recents,
}: {
  prepared: readonly Prepared<PaletteRow>[];
  states: Partial<Record<PaletteSection, PaletteSourceState>>;
  partial: Partial<Record<PaletteSection, string>>;
  query: string;
  /** The ids of what was opened last, newest first. */
  recents: readonly string[];
}) {
  const typed = query.trim() !== "";
  const results = useMemo(
    () =>
      new Map(paletteResults(prepared, query, recents).map((each) => [each.section, each.items])),
    [prepared, query, recents],
  );
  const view = PALETTE_SECTIONS.flatMap((section): PaletteViewSection[] => {
    const items = results.get(section) ?? [];
    const state = states[section] ?? "ready";
    // Before anything is typed only the Bots' own loading shows; a search's sources show theirs.
    const shown = items.length > 0 || (state !== "ready" && (typed || section === "bots"));
    return shown ? [{ section, items, state }] : [];
  });
  const loading = view.some((section) => section.state === "loading");
  /** Holds something to choose; a section that is still loading waits beside the list. */
  const choosable = view.filter(
    (section) => section.items.length > 0 || section.state === "failed",
  );
  const missing = PALETTE_SECTIONS.filter(
    (section) => partial[section] && !results.get(section)?.length,
  );
  return {
    typed,
    loading,
    choosable,
    pending: view.filter((section) => section.items.length === 0 && section.state === "loading"),
    /** Sections with nothing found, of which a part could not be searched. */
    missing,
    nothing: typed && choosable.length === 0 && !loading && missing.length === 0,
    count: view.reduce((sum, section) => sum + section.items.length, 0),
  };
}

/** The words a section's loading and failure are said in. */
export const paletteSource = (section: PaletteSection) =>
  section === "routines" || section === "messages" ? section : "bots";

/** What choosing a row counts as opened: a found topic or passage is a visit to its Bot. */
export const paletteVisit = ({ id, target }: PaletteRow): string =>
  target.kind === "chat" ? `chat:${target.botId}` : id;

/** Stops the reply a Bot is writing, and says how that went. */
export function useStopBot(rows: readonly RosterRow[]): (botId: string) => void {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  return useCallback(
    (botId) => {
      const name = rows.find((row) => row.id === botId)?.bot.name ?? NAMELESS_BOT;
      client.bots.stop({ botId }).then(
        () => tell({ text: t("palette.stopped", { name }) }),
        () => tell({ tone: "error", text: t("palette.stopFailed", { name }) }),
      );
    },
    [rows, client, tell, t],
  );
}
