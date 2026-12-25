import type { CarryOn } from "@novogent/api/schemas/carry-on";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";

import { untilTime, type Reader } from "../index.ts";
import { useApi } from "./api.ts";

/**
 * A reply that stopped halfway, as its chat's card tells it: what holds it and when it goes on, and
 * the actions of whoever's message it answers or manages the Bot (`decides`). Everybody else in the
 * conversation reads the words alone.
 */
export function useCarryOn({
  botId,
  topic,
  name,
  carry,
  reader,
  manages,
}: {
  botId: string;
  topic: string | null;
  name: string;
  carry: CarryOn;
  reader: Reader | null;
  manages: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { client, tell } = useApi();
  const failed = () => tell({ tone: "error", text: t("chat.carry.notChanged") });
  const chat = { botId, ...(topic ? { topic } : {}), id: carry.id };
  const goOn = useMutation({
    mutationFn: (now: boolean) => client.carryOn.goOn({ ...chat, now }),
    onSuccess: ({ started }) => {
      if (!started) tell({ tone: "error", text: t("chat.carry.notStarted", { name }) });
    },
    onError: failed,
  });
  const end = useMutation({ mutationFn: () => client.carryOn.end(chat), onError: failed });
  const ahead = carry.until !== undefined && carry.until > Date.now() ? carry.until : null;
  const when = ahead === null ? "" : untilTime(ahead, Date.now(), i18n.language);
  return {
    text:
      carry.state === "gaveUp"
        ? t("chat.carry.gaveUp", { name })
        : carry.state === "waiting"
          ? t(ahead === null ? "chat.carry.soon" : "chat.carry.waits", { name, when })
          : t(ahead === null ? "chat.carry.stopped" : "chat.carry.renews", { name, when }),
    /** What the button that has it go on says; null while it goes on by itself. */
    action:
      carry.state === "gaveUp"
        ? t("chat.tryAgain")
        : carry.state === "offered"
          ? t(ahead === null ? "chat.carry.goOn" : "chat.carry.goOnThen")
          : null,
    decides: manages || carry.by === reader?.id,
    busy: goOn.isPending || end.isPending,
    /** `now`: without waiting for the limit, for after a change of the model. */
    goOn: (now = false) => goOn.mutate(now),
    end: () => end.mutate(),
  };
}
