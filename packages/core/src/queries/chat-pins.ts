import type { ChatPin } from "@novogent/api/schemas/pins";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo } from "react";

import { useApi } from "./api.ts";

/** A message a person can pin: its row in the chat and the words the pin keeps. */
export interface PinTarget {
  rowId: number;
  role: "user" | "assistant";
  text: string;
  at: number | null;
}

interface PinsValue {
  pinned: ReadonlySet<number>;
  toggle: (target: PinTarget) => void;
}

const PinsContext = createContext<PinsValue | null>(null);
export const PinsProvider = PinsContext.Provider;

/** Whether a row is pinned and the way to switch it; null outside a chat that keeps pins. */
export function usePin(rowId: number | null) {
  const pins = useContext(PinsContext);
  if (!pins || rowId === null) return null;
  return { pinned: pins.pinned.has(rowId), toggle: pins.toggle };
}

/**
 * A chat's pinned messages (the Bot Chat's, or one topic's) and the switch the message actions use.
 * Pinning and unpinning happen at once, each with an undo in its notice, since a pin is a record
 * anyone at the company can undo.
 */
export function useChatPins(botId: string, topic: string | null) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const list = useQuery(orpc.pins.list.queryOptions({ input: { botId, topic } }));
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.pins.list.key() });
  // `mutateAsync` keeps its identity across renders, so the context value changes only with the pins.
  const { mutateAsync: add } = useMutation(orpc.pins.add.mutationOptions({ onSettled: refresh }));
  const { mutateAsync: remove } = useMutation(
    orpc.pins.remove.mutationOptions({ onSettled: refresh }),
  );
  const pins: ChatPin[] = useMemo(() => list.data ?? [], [list.data]);
  const pinned = useMemo(() => new Set(pins.map((pin) => pin.rowId)), [pins]);

  const pin = useCallback(
    (target: PinTarget, undo: boolean) =>
      add({ botId, topic, ...target }).then(
        () =>
          undo &&
          tell({
            text: t("chat.pins.pinned"),
            action: {
              label: t("chat.pins.undo"),
              onPress: () => void remove({ botId, topic, rowId: target.rowId }),
            },
          }),
        () => tell({ tone: "error", text: t("chat.pins.failed") }),
      ),
    [add, remove, botId, topic, t, tell],
  );
  const unpin = useCallback(
    (target: PinTarget) =>
      remove({ botId, topic, rowId: target.rowId }).then(
        () =>
          tell({
            text: t("chat.pins.unpinned"),
            action: { label: t("chat.pins.undo"), onPress: () => void pin(target, false) },
          }),
        () => tell({ tone: "error", text: t("chat.pins.failed") }),
      ),
    [remove, pin, botId, topic, t, tell],
  );
  const toggle = useCallback(
    (target: PinTarget) => void (pinned.has(target.rowId) ? unpin(target) : pin(target, true)),
    [pinned, pin, unpin],
  );
  const value = useMemo(() => ({ pinned, toggle }), [pinned, toggle]);
  return { pins, loaded: list.isSuccess, failed: list.isError, value, unpin };
}
