import type { AppRouterClient } from "@novogent/api/routers/index";
import {
  LATER_FILES_BYTES,
  LATER_MAX,
  type LaterMessage,
  type LaterProblem,
} from "@novogent/api/schemas/later";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { fileSize } from "../chat/attachments.ts";
import { splitLater } from "../chat/later.ts";
import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";
import { useWhenBack } from "./put-off.ts";

const NONE: LaterMessage[] = [];

/** A message box's words and files with the time they go out at. */
export interface NewLater {
  text: string;
  files: Parameters<AppRouterClient["later"]["attach"]>[0]["file"][];
  /** Left out for a stopped Bot: it goes once the Bot may work again. */
  sendAt?: number;
}

/**
 * The person's messages set for later, of the conversation `chat` names or of all: those still to
 * go with the next first, those that went after their time, and those that did not go.
 */
export function useLaterMessages(chat?: string): ReturnType<typeof splitLater> {
  const { orpc } = useApi();
  const list = useQuery({ ...orpc.later.list.queryOptions(), meta: { ownErrorState: true } });
  const all = list.data?.messages ?? NONE;
  return useMemo(() => splitLater(all, chat), [all, chat]);
}

/** Says in the person's language why a message did not go. */
export function useLaterWhy(): (problem: LaterProblem | null) => string {
  const { t } = useTranslation();
  return useCallback((problem) => t(`chat.later.problem.${problem ?? "unknown"}`), [t]);
}

/**
 * Sets, changes and sends messages for later, each failure said as a notice. `audience` is the
 * `revision` of the readers the person sees in the open chat.
 */
export function useLater(audience?: string) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const when = useWhenBack();
  const why = useLaterWhy();
  const { language } = i18n;
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: orpc.later.key() }),
    [queryClient, orpc],
  );
  const failed = useCallback(
    (error: unknown) => {
      const code = errorCodeOf(error);
      tell({
        tone: "error",
        text:
          code === "TOO_MANY"
            ? t("chat.later.tooMany", { count: LATER_MAX })
            : code === "PAYLOAD_TOO_LARGE"
              ? t("chat.later.noRoom", { size: fileSize(LATER_FILES_BYTES, language) })
              : code === "AUDIENCE_CHANGED"
                ? t("chat.later.readers")
                : code === "CONFLICT"
                  ? t("chat.later.onItsWay")
                  : t("chat.later.failed"),
      });
    },
    [t, tell, language],
  );
  const readers = audience === undefined ? {} : { audience };
  const takeBack = (id: string) => client.later.remove({ id });
  const undo = (put: () => Promise<unknown>) => ({
    label: t("company.cards.undo"),
    onPress: () => void put().catch(failed).finally(refresh),
  });

  /** Keeps the message and its files; false when it was not kept, which a notice says. */
  const set = async (chat: string, { text, files, sendAt }: NewLater): Promise<boolean> => {
    try {
      const kept: string[] = [];
      for (const file of files) kept.push((await client.later.attach({ file })).id);
      const { id } = await client.later.set({
        chat,
        text,
        files: kept,
        ...(sendAt === undefined ? {} : { sendAt }),
        ...readers,
      });
      tell({
        text:
          sendAt === undefined ? t("chat.held.kept") : t("chat.later.set", { when: when(sendAt) }),
        action: undo(() => takeBack(id)),
      });
      return true;
    } catch (error) {
      failed(error);
      return false;
    } finally {
      void refresh();
    }
  };
  const change = useMutation({
    mutationFn: ({ id, ...given }: { id: string; text?: string; sendAt?: number }) =>
      client.later.change({ id, ...given, ...readers }),
    onSuccess: ({ sendAt }, given) => {
      if (given.sendAt !== undefined) tell({ text: t("chat.later.set", { when: when(sendAt) }) });
    },
    onError: failed,
    onSettled: refresh,
  });
  const now = useMutation({
    mutationFn: (id: string) => client.later.sendNow({ id, ...readers }),
    onSuccess: ({ problem }) => {
      if (problem) tell({ tone: "error", text: t("chat.later.notSent", { why: why(problem) }) });
    },
    onError: failed,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (message: LaterMessage) => takeBack(message.id),
    onSuccess: (_done, { id, state }) => {
      // Closing the word that one went late takes nothing back.
      if (state === "late") return;
      tell({
        text: t("chat.later.takenBack"),
        action: undo(() => client.later.restore({ id })),
      });
    },
    onError: failed,
    onSettled: refresh,
  });
  return {
    set,
    change: change.mutate,
    changing: change.isPending,
    sendNow: now.mutate,
    remove: remove.mutate,
    /** The message a change is on its way for. */
    busy: now.isPending
      ? now.variables
      : remove.isPending
        ? remove.variables.id
        : change.isPending
          ? change.variables.id
          : null,
  };
}
