import type { Bot } from "@novogent/api/schemas/bots";
import type { CardEvent, CardHandling, CardView } from "@novogent/api/schemas/board";
import { useTranslation } from "@novogent/i18n";
import { useMutation } from "@tanstack/react-query";

import { checkInput, type CheckDraft } from "../company/card-check.ts";
import { useApi } from "./api.ts";
import { useCheckProblem } from "./board-check.ts";
import { useCardChange } from "./board.ts";
import { errorCodeOf } from "./error-key.ts";

/**
 * Changes what a task asks for while `bot` works on it: its run ends and it starts again on the new
 * words. When the run could not be ended the words are kept all the same, and the notice says so.
 */
export function useChangeTask(id: string, bot: Bot | undefined, onChanged: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(id);
  const problemOf = useCheckProblem();
  const name = bot?.name ?? t("board.unknownBot");
  const save = useMutation(
    orpc.board.changeTask.mutationOptions({
      retry: false,
      onSuccess: (card) => {
        change.settle(card);
        tell({ tone: "success", text: t("board.change.done", { bot: name }) });
        onChanged();
      },
      onError: (error) => {
        if (errorCodeOf(error) === "RUN_NOT_STOPPED") {
          tell({ tone: "error", text: t("board.change.notStopped", { bot: name }) });
          void change.recheck();
          onChanged();
          return;
        }
        const problem = problemOf(error);
        if (problem) tell({ tone: "error", text: problem });
        else change.failed(error);
      },
    }),
  );
  return {
    pending: save.isPending,
    save: ({
      check,
      ...words
    }: {
      title: string;
      body: string;
      handling: CardHandling;
      check?: CheckDraft;
    }) => save.mutate({ id, ...words, ...(check ? checkInput(check) : {}) }),
  };
}

export type TaskChange = NonNullable<CardView["changes"]>[number];

/** What happened to a card and each change of its task among it, newest first. */
export const cardStory = ({
  history,
  changes = [],
}: Pick<CardView, "history" | "changes">): (
  | { kind: "event"; at: number; event: CardEvent }
  | { kind: "change"; at: number; change: TaskChange }
)[] =>
  [
    ...history.map((event) => ({ kind: "event" as const, at: event.at, event })),
    ...changes.map((change) => ({ kind: "change" as const, at: change.at, change })),
  ]
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.at - a.entry.at || b.index - a.index)
    .map(({ entry }) => entry);
