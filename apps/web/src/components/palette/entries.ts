import type { SnippetPart } from "@novogent/api/schemas/roster";
import {
  MESSAGE_SEARCH_MIN,
  describeWhen,
  paletteCatalog,
  prepareRankable,
  routineKey,
  seekParam,
  type BotScreen,
  type PaletteCommand,
  type PaletteEntry,
  type PalettePage,
  type PaletteSection,
  type PaletteTarget,
  type RosterRow,
  type Say,
  type TextSize,
  type Theme,
  languageName,
} from "@novogent/core";
import { languages, useTranslation } from "@novogent/i18n";
import { hueForBot, type BotFaceState } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import {
  AlarmClock,
  AlarmClockPlus,
  BookMarked,
  Building2,
  HardDrive,
  History,
  House,
  Info,
  KeyRound,
  Keyboard,
  Languages,
  LayoutGrid,
  ListFilter,
  LogOut,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  ScrollText,
  Server,
  Settings,
  Sparkles,
  Square,
  Sun,
  Type,
  UserRound,
  UserRoundPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useBotMachines, type MachineText } from "@/components/roster/machines";
import { useRosterWords } from "@/components/roster/words";
import { useTopicName } from "@/components/topics/use-topics";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

/** What a row draws before its words: a Bot's face, or an icon (in a Bot's hue when it acts on one). */
export type Lead =
  | { kind: "face"; botId: string; hue: number; state: BotFaceState }
  | { kind: "icon"; icon: LucideIcon; hue: number | null };

/** One row of the palette, in words, with what choosing it does. */
export interface WebEntry extends PaletteEntry {
  target: PaletteTarget;
  lead: Lead;
  machine?: MachineText;
  /** The choice in use now: a tick instead of a shortcut. */
  current?: boolean;
  /** The combination that also runs it, shown on devices with a keyboard. */
  keys?: string;
  /** The drawing of the icon the topic it opens was given, before its name. */
  iconMask?: string | undefined;
  /** When the chat it opens last moved. */
  time?: string | null;
  /** A found passage, its searched words marked. */
  /** A found passage, with the name of the chat it is in. */
  passage?: {
    chat: string;
    from: "you" | "bot" | "unknown";
    parts: SnippetPart[];
  };
}

/** How a section's source stands, for its own loading and error row. */
export type SourceState = "ready" | "loading" | "failed";

const PAGE_ICONS: Record<PalettePage, LucideIcon> = {
  home: House,
  bots: LayoutGrid,
  routines: AlarmClock,
  settings: Settings,
  models: Sparkles,
  localModels: HardDrive,
  server: Server,
  about: Info,
  invitations: Users,
  company: Building2,
  policy: ScrollText,
  rules: NotebookPen,
  changes: History,
};

const SCREEN_ICONS: Record<BotScreen, LucideIcon> = {
  about: UserRound,
  routines: AlarmClock,
  newRoutine: AlarmClockPlus,
  memory: BookMarked,
  abilities: Sparkles,
  connections: LayoutGrid,
  passwords: KeyRound,
};

const THEME_ICONS: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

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
 * topics and passages from `roster.search`, whose loading and error state the messages show.
 */
export function usePaletteEntries({
  open,
  query,
  theme,
  textSize,
  language,
  keyboard,
}: {
  open: boolean;
  query: string;
  theme: Theme;
  textSize: TextSize;
  language: string;
  keyboard: boolean;
}) {
  const { t } = useTranslation();
  const { roster, selectedId } = useShell();
  const rosterWords = useRosterWords();
  const machines = useBotMachines();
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
    ...orpc.roster.search.queryOptions({ input: { query: settled } }),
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
      keyboard,
      theme,
      textSize,
      language,
      languages,
    });
    return catalog.map((item) => commandEntry(item));

    function commandEntry(item: PaletteCommand): WebEntry {
      const base = {
        id: item.id,
        section: item.section,
        target: item.target,
        ...(item.suggested === undefined ? {} : { suggested: item.suggested }),
        ...(item.boost === undefined ? {} : { boost: item.boost }),
        ...(item.current ? { current: true } : {}),
      };
      const name = item.botName ?? "";
      const botHue = (botId: string) => {
        const row = byId.get(botId);
        return row ? hueForBot(row.bot) : null;
      };
      const target = item.target;
      switch (target.kind) {
        case "page":
          return {
            ...base,
            title: t(`palette.pages.${target.page}`),
            keywords: t(`palette.pageWords.${target.page}`),
            lead: { kind: "icon", icon: PAGE_ICONS[target.page], hue: null },
          };
        case "botScreen":
          return {
            ...base,
            title: t(`palette.botScreens.${target.screen}`, { name }),
            keywords: t(`palette.botScreenWords.${target.screen}`),
            lead: { kind: "icon", icon: SCREEN_ICONS[target.screen], hue: botHue(target.botId) },
          };
        case "stop":
          return {
            ...base,
            title: t("palette.commands.stop", { name }),
            subtitle: t("palette.commands.stopDetail"),
            keywords: t("palette.commands.stopWords"),
            lead: { kind: "icon", icon: Square, hue: botHue(target.botId) },
          };
        case "giveTask":
          return {
            ...base,
            title: t("palette.commands.giveTask"),
            keywords: t("palette.commands.giveTaskWords"),
            lead: { kind: "icon", icon: Plus, hue: null },
          };
        case "newBot":
          return {
            ...base,
            title: t("palette.commands.newBot"),
            keywords: t("palette.commands.newBotWords"),
            keys: "mod+n",
            lead: { kind: "icon", icon: UserRoundPlus, hue: null },
          };
        case "editMenu":
          return {
            ...base,
            title: t("menuEditor.title"),
            keywords: t("palette.commands.editMenuWords"),
            lead: { kind: "icon", icon: ListFilter, hue: null },
          };
        case "shortcuts":
          return {
            ...base,
            title: t("palette.commands.shortcuts"),
            keywords: t("palette.commands.shortcutsWords"),
            keys: "mod+/",
            lead: { kind: "icon", icon: Keyboard, hue: null },
          };
        case "signOut":
          return {
            ...base,
            title: t("palette.commands.signOut"),
            keywords: t("palette.commands.signOutWords"),
            lead: { kind: "icon", icon: LogOut, hue: null },
          };
        case "theme":
          return {
            ...base,
            title: t(`palette.theme.${target.theme}`),
            subtitle: t("settings.appearance.theme"),
            keywords: t("palette.theme.words"),
            lead: { kind: "icon", icon: THEME_ICONS[target.theme], hue: null },
          };
        case "textSize":
          return {
            ...base,
            title: t(`settings.appearance.${target.size}`),
            subtitle: t("settings.appearance.textSize"),
            keywords: t("palette.textSizeWords"),
            lead: { kind: "icon", icon: Type, hue: null },
          };
        case "language":
          return {
            ...base,
            title: languageName(target.language, target.language),
            subtitle: t("settings.language.title"),
            keywords: t("palette.languageWords"),
            lead: { kind: "icon", icon: Languages, hue: null },
          };
      }
    }
  }, [rows, byId, selectedId, access.data?.superadmin, keyboard, theme, textSize, language, t]);

  const botEntries = useMemo(
    (): WebEntry[] =>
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

  const routineEntries = useMemo((): WebEntry[] => {
    const say: Say = (key, values) => (values ? t(key, values) : t(key));
    return (routines.data?.routines ?? []).flatMap((routine) => {
      const row = byId.get(routine.botId);
      if (!row) return [];
      const when =
        routine.status === "paused"
          ? t("palette.routine.paused")
          : routine.status === "done"
            ? t("palette.routine.done")
            : describeWhen(routine.schedule, { say, locale: language }, routine.timezone);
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
  const messageEntries = useMemo((): WebEntry[] => {
    if (!current) return [];
    return (messages.data?.matches ?? []).flatMap((match) => {
      const row = byId.get(match.botId);
      if (!row) return [];
      return [
        {
          id: match.topic ? `message:${match.botId}:${match.topic.id}` : `message:${match.botId}`,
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
          time: match.at === null ? null : rosterWords.time(match.at, roster.now),
        },
      ];
    });
  }, [current, messages.data, byId, rosterWords, roster.now, chatName]);

  const topicEntries = useMemo((): WebEntry[] => {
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
          time: at === null ? null : rosterWords.time(at, roster.now),
        },
      ];
    });
  }, [current, messages.data, byId, rosterWords, roster.now, t]);

  const entries = useMemo((): WebEntry[] => {
    const all = [
      ...botEntries,
      ...topicEntries,
      ...commandEntries,
      ...routineEntries,
      ...messageEntries,
    ];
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
  }, [botEntries, topicEntries, commandEntries, routineEntries, messageEntries, machines]);
  const prepared = useMemo(() => prepareRankable(entries), [entries]);

  const states: Partial<Record<PaletteSection, SourceState>> = {
    bots:
      roster.status === "loading"
        ? "loading"
        : roster.status === "unreachable" && rows.length === 0
          ? "failed"
          : "ready",
    routines: trimmed
      ? routines.isError && !routines.data
        ? "failed"
        : routines.isPending
          ? "loading"
          : "ready"
      : "ready",
    messages:
      trimmed.length < MESSAGE_SEARCH_MIN
        ? "ready"
        : trimmed !== settled || messages.isPending || messages.isFetching
          ? "loading"
          : messages.isError
            ? "failed"
            : "ready",
  };

  const partial: Partial<Record<PaletteSection, string>> = {};
  if (current && messages.data?.partial) partial.messages = t("palette.partial");
  if (trimmed && routines.data?.offline.length) partial.routines = t("palette.partialRoutines");

  return {
    prepared,
    states,
    partial,
    retry: (section: PaletteSection) => {
      if (section === "bots") roster.retry();
      else if (section === "routines") void routines.refetch();
      else if (section === "messages") void messages.refetch();
    },
  };
}
