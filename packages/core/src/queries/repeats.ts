import type { Repeat } from "@novogent/api/schemas/actions";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { doneLabel } from "../index.ts";
import { useApi } from "./api.ts";

const NONE: Repeat[] = [];

/** The Bots that go on making the same call, where the person may read along. */
export function useRepeats(): Repeat[] {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.actions.repeats.queryOptions(),
    meta: { ownErrorState: true },
  });
  return list.data ?? NONE;
}

/** One repeat in words, with the press that stops it and the one that lets the Bot go on. */
export function useRepeat(repeat: Repeat, botName: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { botId, turn, tool, summary, tries, work } = repeat;
  const settled = {
    onError: () => tell({ tone: "error", text: t("shell.forYou.repeat.failed") }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: orpc.actions.repeats.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
    },
  };
  const stop = useMutation(
    orpc.actions.stopRepeat.mutationOptions({
      ...settled,
      onSuccess: ({ stopped }) =>
        tell({
          text: !stopped
            ? t("shell.forYou.repeat.ended")
            : work?.kind === "card"
              ? t("shell.forYou.repeat.cardStopped")
              : t("shell.forYou.repeat.stopped"),
        }),
    }),
  );
  const close = useMutation(orpc.actions.closeRepeat.mutationOptions(settled));
  const label = doneLabel(tool, false);
  const step = "name" in label ? label.name : t(label.key);
  const where = !work
    ? t("shell.forYou.repeat.inChat")
    : work.name
      ? t(`shell.forYou.repeat.in.${work.kind}`, { name: work.name })
      : t(`shell.forYou.repeat.inUnnamed.${work.kind}`);
  return {
    title: t("shell.forYou.repeat.title", { name: botName }),
    lines: [where, t("shell.forYou.repeat.tried", { step, count: tries })],
    /** What the step was asked for, as its record has it. */
    detail: summary,
    /** The message the person finishes, for the chat that says what to do instead. */
    draft: work
      ? t(`shell.forYou.repeat.draft.${work.kind}`, { name: work.name ?? "", step })
      : t("shell.forYou.repeat.draft.chat", { step }),
    busy: stop.isPending || close.isPending,
    stopping: stop.isPending,
    stop: () => stop.mutate({ botId, turn }),
    leave: () => close.mutate({ botId, turn }),
  };
}
