import type { CarryOn } from "@novogent/api/schemas/carry-on";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";

import { untilTime, type Reader } from "../index.ts";
import { useApi } from "./api.ts";
import { useChatWords } from "./chat-words.ts";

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
  const { i18n } = useTranslation();
  const { t, step: stepWords } = useChatWords();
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
  const byItself = carry.state === "waiting" || carry.state === "running";
  const restarted = carry.reason === "restart";
  const text = () => {
    if (restarted) {
      if (byItself) return t("chat.carry.restart.goesOn", { name });
      if (carry.state === "gaveUp") return t("chat.carry.restart.gaveUp", { name });
      if (carry.state !== "uncertain" || !carry.step)
        return t("chat.carry.restart.stopped", { name });
      const { tool, label } = carry.step;
      const step = stepWords({ tool, ...(label ? { label } : {}) }, "running").words;
      return t("chat.carry.restart.uncertain", { name, step });
    }
    if (carry.state === "gaveUp") return t("chat.carry.gaveUp", { name });
    if (byItself) return t(ahead === null ? "chat.carry.soon" : "chat.carry.waits", { name, when });
    return t(ahead === null ? "chat.carry.stopped" : "chat.carry.renews", { name, when });
  };
  const action = () => {
    if (byItself) return null;
    if (carry.state === "gaveUp") return t(restarted ? "chat.sendAgain" : "chat.tryAgain");
    return t(ahead === null ? "chat.carry.goOn" : "chat.carry.goOnThen");
  };
  return {
    text: text(),
    /** What the button that has it go on says; null while it goes on by itself. */
    action: action(),
    /** What the button that ends the wait says; null once the Bot goes on. */
    ending:
      carry.state === "running" ? null : t(restarted && byItself ? "chat.stop" : "chat.carry.end"),
    /** Whether another model is a way out: it is for a limit, not for a restart. */
    byModel: !restarted,
    decides: manages || carry.by === reader?.id,
    busy: goOn.isPending || end.isPending,
    /** `now`: without waiting for the limit, for after a change of the model. */
    goOn: (now = false) => goOn.mutate(now),
    end: () => end.mutate(),
  };
}
