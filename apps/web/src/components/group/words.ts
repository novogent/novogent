import type { RoomLine } from "@novogent/core";
import { stepLabel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useCallback } from "react";

import type { MemberView } from "./members";
import { useJoinNames } from "./members";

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
