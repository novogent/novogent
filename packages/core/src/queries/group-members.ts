import type { Bot } from "@novogent/api/schemas/bots";
import type { GroupItem, GroupMember } from "@novogent/api/schemas/groups";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useCallback, useMemo } from "react";

import { stepLabel } from "../chat/steps.ts";
import { shownNames, type RoomLine } from "../groups/lines.ts";
import type { MachineText } from "../roster-words.ts";
import { useBotList } from "./bots-page.ts";

/** A group member as the screens draw it: its handle, its name now and its colour. */
export interface MemberView {
  id: string;
  handle: string;
  name: string;
  hue: number;
  bot: Bot | null;
  /** On another computer: it reads no files and cannot be taken out. */
  elsewhere: boolean;
}

/** A member named with the computer it runs on, where several could be meant. */
export type LabelledMember = MemberView & { machine: MachineText | undefined };

/** Bots that spoke or left here and are in the group no more, as their old messages show them. */
export function useFormerMembers(
  items: readonly GroupItem[],
  members: readonly MemberView[],
): MemberView[] {
  const bots = useBotList().data;
  return useMemo(() => {
    const seen = new Set(
      items.flatMap((item) =>
        item.kind === "reply"
          ? [item.botId]
          : item.kind === "note"
            ? [...(item.botIds ?? []), ...(item.leftIds ?? [])]
            : [],
      ),
    );
    for (const { id } of members) seen.delete(id);
    return [...seen].flatMap((id) => {
      const bot = bots?.find((each) => each.id === id);
      if (!bot) return [];
      return [{ id, handle: "", name: bot.name, hue: hueForBot(bot), bot, elsewhere: false }];
    });
  }, [items, members, bots]);
}

/** The members of a group with the names and colours their Bots wear now. */
export function useGroupMembers(members: readonly GroupMember[] | undefined): MemberView[] {
  const bots = useBotList().data;
  return useMemo(
    () =>
      (members ?? []).map((member) => {
        const bot = bots?.find((each) => each.id === member.botId) ?? null;
        return {
          id: member.botId,
          handle: member.handle,
          name: bot?.name ?? member.name,
          hue: hueForBot(bot ?? { id: member.botId }),
          bot,
          elsewhere: member.elsewhere === true,
        };
      }),
    [members, bots],
  );
}

/** Names joined the way the person's language joins them: "Ada, Bora and Nova", or "… and 2 more". */
export function useJoinNames(): (names: readonly string[]) => string {
  const { t, i18n } = useTranslation();
  const list = useMemo(
    () => new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" }),
    [i18n.language],
  );
  return useCallback(
    (names: readonly string[]) => {
      const shown = shownNames(names);
      if (shown.more === 0) return list.format(shown.names);
      return t("groups.andMore", {
        names: joinList(shown.names, i18n.language),
        count: shown.more,
      });
    },
    [i18n.language, list, t],
  );
}

/** The group header's live line in words, and the member it is about (for its colour). */
export function useRoomLineWords(members: readonly MemberView[]) {
  const { t } = useTranslation();
  const joinNames = useJoinNames();
  return useCallback(
    (line: RoomLine): { text: string; about: MemberView | null } => {
      const member = (id: string) => members.find((each) => each.id === id) ?? null;
      const nameOf = (id: string) => member(id)?.name ?? t("groups.notes.someone");
      switch (line.kind) {
        case "stopping":
          return { text: t("groups.line.stopping"), about: null };
        case "stoppingOne":
          return {
            text: t("groups.line.stoppingOne", { name: nameOf(line.botId) }),
            about: member(line.botId),
          };
        case "needsOk":
          return {
            text: t("groups.line.needsOk", { name: nameOf(line.botId) }),
            about: member(line.botId),
          };
        case "step": {
          const { key, detail } = stepLabel(line.step, "running");
          const step = [t(key), detail].filter(Boolean).join(" · ");
          return {
            text: t("groups.line.step", { name: nameOf(line.botId), step }),
            about: member(line.botId),
          };
        }
        case "replying":
          return {
            text: t("groups.line.replying", { name: nameOf(line.botId) }),
            about: member(line.botId),
          };
        case "thinking":
          return {
            text: t("groups.line.thinking", { name: nameOf(line.botId) }),
            about: member(line.botId),
          };
        case "talking":
          return { text: t("groups.line.talking"), about: null };
        case "to":
          return {
            text: t("groups.line.to", { names: joinNames(line.botIds.map(nameOf)) }),
            about: line.botIds.length === 1 ? member(line.botIds[0] ?? "") : null,
          };
        case "count":
          return { text: t("groups.line.count", { count: line.count }), about: null };
      }
    },
    [members, t, joinNames],
  );
}

/** A note between the messages of a room, as one line; null for one that says nothing. */
export function useRoomNoteWords(members: readonly MemberView[]) {
  const { t } = useTranslation();
  const joinNames = useJoinNames();
  return useCallback(
    (note: Extract<GroupItem, { kind: "note" }>, count: number): string | null => {
      const nameOf = (id: string | undefined) =>
        members.find((member) => member.id === id)?.name ?? t("groups.notes.someone");
      switch (note.note) {
        case "stopped":
          return t("groups.notes.stopped");
        case "renamed":
          return t("groups.notes.renamed", { name: note.name ?? "" });
        case "members": {
          const joined = joinNames((note.botIds ?? []).map(nameOf));
          const left = joinNames((note.leftIds ?? []).map(nameOf));
          if (!joined && !left) return null;
          if (joined && left) return t("groups.notes.swapped", { joined, left });
          return joined
            ? t("groups.notes.joined", { names: joined })
            : t("groups.notes.left", { names: left });
        }
        case "assigned": {
          const names = joinNames((note.botIds ?? []).map(nameOf));
          return note.botId
            ? t("groups.notes.assignedBy", { lead: nameOf(note.botId), names })
            : t("groups.notes.assigned", { names });
        }
        case "unavailable":
          return t("groups.notes.unavailable", { name: nameOf(note.botId) });
        case "failed":
          return t("groups.notes.failed", { name: nameOf(note.botId) });
        case "paused":
          return t("groups.notes.paused", { count });
        case "memberStopped":
          return t("groups.notes.memberStopped", {
            name: nameOf(note.botId),
            who: note.by?.name ?? t("groups.page.someone"),
          });
        case "memberSkipped":
          return t("groups.notes.memberSkipped", {
            name: nameOf(note.botId),
            who: note.by?.name ?? t("groups.page.someone"),
          });
        case "quieted":
          return t("groups.notes.quieted", {
            name: nameOf(note.botId),
            who: note.by?.name ?? t("groups.page.someone"),
          });
        case "unquieted":
          return t("groups.notes.unquieted", {
            name: nameOf(note.botId),
            who: note.by?.name ?? t("groups.page.someone"),
          });
        case "continued":
        case "passed":
        case "ended":
          return null;
      }
    },
    [members, t, joinNames],
  );
}
