import {
  SAVED_MAX,
  SAVED_TEXT_MAX,
  type NewSavedMessage,
  type SavedChange,
  type SavedMessage,
} from "@novogent/api/schemas/saved-messages";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { savedFor, savedName } from "../index.ts";
import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";

const NONE: SavedMessage[] = [];

/** The person's saved messages and those owners offer; `here` are the ones a chat with `botId` offers. */
export function useSavedMessages(botId: string | null) {
  const { orpc } = useApi();
  const query = useQuery({ ...orpc.saved.list.queryOptions(), meta: { ownErrorState: true } });
  const all = query.data?.messages ?? NONE;
  const here = useMemo(() => (botId === null ? all : savedFor(all, botId)), [all, botId]);
  return { query, all, here };
}

/** Saves, changes, orders and deletes saved messages; a save and a delete carry an Undo. */
export function useSaveMessages() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const listKey = orpc.saved.list.queryKey();
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.saved.key() });
  const failed = (error: unknown) =>
    tell({
      tone: "error",
      text:
        errorCodeOf(error) === "CONFLICT"
          ? t("chat.saved.full", { count: SAVED_MAX })
          : t("chat.saved.failed"),
    });
  const undo = (put: () => Promise<unknown>) => ({
    label: t("company.cards.undo"),
    onPress: () => void put().catch(failed).finally(refresh),
  });
  const save = useMutation({
    mutationFn: (given: NewSavedMessage) => client.saved.save(given),
    onSuccess: ({ id }) =>
      tell({ text: t("chat.saved.done"), action: undo(() => client.saved.remove({ id })) }),
    onError: failed,
    onSettled: refresh,
  });
  const change = useMutation({
    mutationFn: (given: SavedChange) => client.saved.change(given),
    onError: failed,
    onSettled: refresh,
  });
  const order = useMutation({
    mutationFn: (ids: string[]) => client.saved.order({ ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      queryClient.setQueryData(listKey, (held) => {
        if (!held) return held;
        const place = new Map(ids.map((id, index) => [id, index]));
        const at = ({ id }: SavedMessage) => place.get(id) ?? ids.length;
        return { messages: [...held.messages].sort((a, b) => at(a) - at(b)) };
      });
    },
    onError: failed,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: ({ id }: SavedMessage) => client.saved.remove({ id }),
    onSuccess: (_done, { name, text, botId, shared, position }) =>
      tell({
        text: t("chat.saved.removed", { name }),
        action: undo(() => client.saved.save({ name, text, botId, shared, position })),
      }),
    onError: failed,
    onSettled: refresh,
  });
  return {
    /** Keeps words under their first ones, for every chat. */
    keep: (text: string) => {
      if (text.length > SAVED_TEXT_MAX) tell({ tone: "error", text: t("chat.saved.tooLong") });
      else save.mutate({ name: savedName(text), text, botId: null });
    },
    change: change.mutate,
    order: order.mutate,
    remove: remove.mutate,
    changing: change.isPending,
  };
}
