import type { PlacedWait, Wait } from "@novogent/api/schemas/waits";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useRoutineWords } from "./routines.ts";

const NONE: Wait[] = [];
const NOWHERE: PlacedWait[] = [];

type Place = Pick<PlacedWait, "botId" | "topic">;

const chatOf = ({ botId, topic }: Place) => ({ botId, ...(topic === null ? {} : { topic }) });

/** A wait in words, beside the name of its Bot. */
export function usePlacedWaitWords(): (name: string, wait: Wait) => string {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  return (name, { kind, label, state, until, unlessWritten }) => {
    if (state !== "waiting") return t(`chat.waits.${state}`, { name, label });
    const words = unlessWritten ? "timeUnless" : kind === "time" ? "time" : "for";
    return t(`chat.waits.${words}`, { label, name, when: moment(until) });
  };
}

/** What a person may do about the waits of one chat. */
function useWaitActions(at: Place) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const place = chatOf(at);
  const onSettled = () => queryClient.invalidateQueries({ queryKey: orpc.waits.key() });
  const onError = () => tell({ tone: "error", text: t("chat.waits.notChanged") });
  const move = useMutation({
    mutationFn: ({ id, until }: { id: string; until: number }) =>
      client.waits.change({ ...place, id, until: new Date(until).toISOString() }),
    onError,
    onSettled,
  });
  const bringBack = useMutation({
    mutationFn: ({ id }: Pick<Wait, "id">) => client.waits.bringBack({ ...place, id }),
    onError,
    onSettled,
  });
  const cancel = useMutation({
    mutationFn: ({ id }: Pick<Wait, "id" | "state">) =>
      client.waits.cancel({ ...place, id, canceled: true }),
    onSuccess: (_, { id, state }) => {
      if (state !== "waiting") return;
      tell({
        text: t("chat.waits.canceled"),
        action: {
          label: t("company.cards.undo"),
          onPress: () =>
            void client.waits
              .cancel({ ...place, id, canceled: false })
              .catch(onError)
              .finally(onSettled),
        },
      });
    },
    onError,
    onSettled,
  });
  const running = [move, cancel, bringBack].find((each) => each.isPending);
  return {
    move: move.mutate,
    cancel: cancel.mutate,
    bringBack: bringBack.mutate,
    /** The wait a change is on its way for. */
    busy: running?.variables?.id ?? null,
  };
}

/** What the Bot waits for in this chat, in words, and what its person may do about each. */
export function useChatWaits({ botId, topic, name }: Place & { name: string }) {
  const { orpc } = useApi();
  const words = usePlacedWaitWords();
  const actions = useWaitActions({ botId, topic });
  const list = useQuery({
    ...orpc.waits.list.queryOptions({ input: chatOf({ botId, topic }) }),
    meta: { ownErrorState: true },
  });
  return {
    waits: (list.data?.waits ?? NONE).map((wait) => ({ ...wait, text: words(name, wait) })),
    ...actions,
  };
}

/** Every wait of the chats the person takes part in, the next one first. */
export function useEveryWait() {
  const { orpc } = useApi();
  const list = useQuery({ ...orpc.waits.all.queryOptions(), meta: { ownErrorState: true } });
  return { waits: list.data?.waits ?? NOWHERE, failed: list.isError, retry: list.refetch };
}

/** One wait of such a list, in words, and the way to end it. */
export function usePlacedWait(wait: PlacedWait, name: string) {
  const words = usePlacedWaitWords();
  const { cancel, busy } = useWaitActions(wait);
  return { text: words(name, wait), cancel: () => cancel(wait), busy: busy !== null };
}
