import {
  desktopCallNote,
  type DesktopNote,
  followLive,
  type NoteTranslate,
  RosterNews,
  type RosterState,
} from "@novogent/core";
import { useBudgetNews, useDecisionNews, useNoteRules, NAMELESS_BOT } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Platform } from "react-native";

import { useMachineLabels } from "@/components/roster/machines";
import { useRosterWords } from "@/components/roster/row";
import { useInFront } from "@/lib/device";
import { useSession } from "@/lib/session";

import { showNote } from "./push-notes";
import { useKeptPush } from "./push-store";

/**
 * Writes the notes of an iPhone or iPad from the live channel, by the same rules as the desktop
 * app's, until the phone is signed up for pushes, which then bring them. What came while the app was
 * away is on its screens and starts no notes on the return.
 */
export function usePhoneNews(roster: RosterState, on: boolean): void {
  const { client, workspace } = useSession();
  const { t } = useTranslation();
  const words = useRosterWords();
  const front = useInFront();
  const { id } = workspace;
  const { device } = useKeptPush(id);
  const writes = Platform.OS === "ios" && on && !device && front && roster.connected;
  const notify = useMemo(
    () => (writes ? (note: DesktopNote) => void showNote(id, note) : undefined),
    [writes, id],
  );
  const choices = useNoteRules(writes);

  const bots = useMemo(() => roster.rows.map((row) => row.bot), [roster.rows]);
  const machines = useMachineLabels(bots);
  const names = useMemo(
    () => new Map(bots.map((bot) => [bot.id, machines.get(bot.id)?.botName ?? bot.name])),
    [bots, machines],
  );
  const botName = useCallback((bot: string) => names.get(bot) ?? NAMELESS_BOT, [names]);
  useDecisionNews(choices, botName, notify);
  useBudgetNews(choices, botName, notify);

  const news = useRef<RosterNews | null>(null);
  const settled = roster.status !== "loading";
  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || !settled) return;
    news.current ??= new RosterNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(roster.rows, choices, words, say)) notify(note);
  }, [notify, choices, settled, roster.rows, words, t]);

  useEffect(() => {
    if (!notify || !choices) return;
    return followLive(client, (signal) => {
      if (signal.type !== "callNote") return;
      const say: NoteTranslate = (key, values) => t(key, values ?? {});
      const note = desktopCallNote(signal.note, choices, say);
      if (note) notify(note);
    });
  }, [client, notify, choices, t]);
}
