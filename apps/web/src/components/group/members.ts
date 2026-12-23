import type { Bot } from "@novogent/api/schemas/bots";
import type { GroupItem, GroupMember } from "@novogent/api/schemas/groups";
import { shownNames } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { orpc } from "@/utils/orpc";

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

/** Bots that spoke or left here and are in the group no more, as their old messages show them. */
export function useFormerMembers(
  items: readonly GroupItem[],
  members: readonly MemberView[],
): MemberView[] {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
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
      const bot = bots.data?.find((each) => each.id === id);
      if (!bot) return [];
      return [{ id, handle: "", name: bot.name, hue: hueForBot(bot), bot, elsewhere: false }];
    });
  }, [items, members, bots.data]);
}

/** The members of a group with the names and colours their Bots wear now. */
export function useGroupMembers(members: readonly GroupMember[] | undefined): MemberView[] {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  return useMemo(
    () =>
      (members ?? []).map((member) => {
        const bot = bots.data?.find((each) => each.id === member.botId) ?? null;
        return {
          id: member.botId,
          handle: member.handle,
          name: bot?.name ?? member.name,
          hue: hueForBot(bot ?? { id: member.botId }),
          bot,
          elsewhere: member.elsewhere === true,
        };
      }),
    [members, bots.data],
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
