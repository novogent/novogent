import type { Wait } from "@novogent/api/schemas/waits";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useRoutineWords } from "./routines.ts";

const NONE: Wait[] = [];

/** What the Bot waits for in this chat, in words, and what its person may do about each. */
export function useWaits({
  botId,
  topic,
  name,
}: {
  botId: string;
  topic: string | null;
  name: string;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { moment } = useRoutineWords();
  const place = { botId, ...(topic === null ? {} : { topic }) };
  const list = useQuery({
    ...orpc.waits.list.queryOptions({ input: place }),
    meta: { ownErrorState: true },
  });
  const onSettled = () => queryClient.invalidateQueries({ queryKey: orpc.waits.key() });
  const onError = () => tell({ tone: "error", text: t("chat.waits.notChanged") });
  const move = useMutation({
    mutationFn: ({ id, until }: { id: string; until: number }) =>
      client.waits.change({ ...place, id, until: new Date(until).toISOString() }),
    onError,
    onSettled,
  });
  const cancel = useMutation({
    mutationFn: ({ id }: Pick<Wait, "id" | "state">) =>
      client.waits.cancel({ ...place, id, canceled: true }),
    onSuccess: (_, { id, state }) => {
      if (state === "failed") return;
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
  const words = ({ kind, label, state, until }: Wait) => {
    if (state !== "waiting") return t(`chat.waits.${state}`, { name, label });
    return t(kind === "time" ? "chat.waits.time" : "chat.waits.for", {
      label,
      name,
      when: moment(until),
    });
  };
  return {
    waits: (list.data?.waits ?? NONE).map((wait) => ({ ...wait, text: words(wait) })),
    move: move.mutate,
    cancel: cancel.mutate,
    /** The wait a change is on its way for. */
    busy: move.isPending ? move.variables.id : cancel.isPending ? cancel.variables.id : null,
  };
}
