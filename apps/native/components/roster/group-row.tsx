import { type GroupRosterRow, lastLine } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { useToast } from "@novogent/ui-native/components/toast";
import { Menu } from "@novogent/ui-native/components/select";
import { useQueryClient } from "@tanstack/react-query";
import { Pin, PinOff, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

import { RowFrame, useRosterWords } from "./row";

/** Where each face of a stack sits, as fractions of its size, by how many there are. */
const PLACES: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0.19, 0.19]],
  2: [
    [0, 0],
    [0.38, 0.38],
  ],
  3: [
    [0, 0.04],
    [0.38, 0.04],
    [0.19, 0.38],
  ],
};

/** A group's face: up to three members' faces in one square. */
export function FaceStack({
  ids,
  size,
  state = "idle",
}: {
  ids: readonly string[];
  size: number;
  state?: BotFaceState;
}) {
  const shown = ids.slice(0, 3);
  const places = PLACES[shown.length] ?? [];
  return (
    <View style={{ width: size, height: size }}>
      {shown.map((id, index) => {
        const [x, y] = places[index] ?? [0, 0];
        return (
          <View key={id} style={{ position: "absolute", start: x * size, top: y * size }}>
            <BotFace botId={id} size={Math.max(18, Math.round(size * 0.62))} state={state} />
          </View>
        );
      })}
    </View>
  );
}

/** One group chat on the roster. One that lost a Bot opens nothing and only offers to be deleted. */
export function GroupRow({
  row,
  now,
  selected,
  last,
}: {
  row: GroupRosterRow;
  now: number;
  selected: boolean;
  last: boolean;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster, layout } = useShell();
  const { person, client } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const { group } = row;
  const pinned = layout.pinned.includes(group.id);
  const members = group.members.map((member) => ({
    id: member.botId,
    handle: member.handle,
    name: roster.rows.find((each) => each.id === member.botId)?.bot.name ?? member.name,
  }));
  const said = lastLine(group.recent, members);
  const from = said?.from;
  const mine = from?.kind === "person" && (from.id === null || from.id === person.id);
  const speaker =
    from?.kind === "bot"
      ? (members.find((member) => member.id === from.botId)?.name ?? "")
      : (from?.name ?? "");
  const line = group.closed
    ? t("groups.roster.closed")
    : row.face === "waiting"
      ? t("groups.roster.needsYou")
      : row.face === "working"
        ? t("groups.roster.talking")
        : said && mine
          ? t("groups.roster.you", { text: said.text })
          : said
            ? t("groups.roster.said", { name: speaker, text: said.text })
            : t("groups.roster.members", { count: group.members.length });
  const time = group.closed ? "" : words.time(row.at, now);
  const remove = async () => {
    try {
      await client.groups.remove({ groupId: group.id });
      toast({ text: t("groups.sheet.deleted", { name: group.name }) });
      void queryClient.invalidateQueries();
    } catch {
      toast({ text: t("groups.sheet.deleteFailed") });
    }
  };
  return (
    <>
      <RowFrame
        testID={`group-${group.id}`}
        art={
          <FaceStack
            ids={members.map((member) => member.id)}
            size={44}
            state={group.closed ? "offline" : row.face}
          />
        }
        name={group.name}
        time={time}
        line={line}
        muted={group.closed}
        loud={row.face !== "idle"}
        unread={row.unread}
        selected={selected}
        last={last}
        spoken={[group.name, line, time, row.unread ? t("groups.roster.unread") : null]
          .filter(Boolean)
          .join(", ")}
        onLongPress={() => setAsking(true)}
        menuLabel={t("sections.more", { name: group.name })}
        onPress={() => (group.closed ? setAsking(true) : go(`/groups/${group.id}`))}
      />
      <Menu
        open={asking}
        onClose={() => setAsking(false)}
        title={group.name}
        actions={[
          {
            label: t(pinned ? "roster.menu.unpin" : "roster.menu.pin"),
            icon: pinned ? PinOff : Pin,
            onPress: () => layout.setPinned(group.id, !pinned),
          },
          ...(group.closed
            ? [
                {
                  label: t("groups.roster.delete", { name: group.name }),
                  icon: Trash2,
                  danger: true,
                  onPress: () => void remove(),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}
