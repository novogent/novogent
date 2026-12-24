import type { DecisionView, ReviewItem, ReviewVerdict } from "@novogent/api/schemas/company";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { decisionState } from "../index.ts";
import { useApi } from "./api.ts";
import { refreshDecisionLists } from "./company-live.ts";
import { useDecisionCard, type NameOfBot } from "./decisions.ts";

/** What the person says of one option before it is sent. */
export interface ReviewDraft {
  verdict: ReviewVerdict | null;
  note: string;
}

type Drafts = Record<string, ReviewDraft>;

const NONE: ReviewDraft = { verdict: null, note: "" };

/** Every option has a verdict and every change says what to change. */
const complete = (items: readonly ReviewItem[], drafts: Drafts) =>
  items.every((item) => {
    const each = drafts[item.id];
    return each?.verdict && (each.verdict !== "change" || each.note.trim() !== "");
  });

/**
 * Options a Bot asked a person to review: one verdict for all of them, or a verdict and a note on
 * each (`editing`) sent together. `ready` says the drafts may be sent.
 */
export function useReview({
  decisionId,
  initial,
  botName,
}: {
  decisionId: string;
  initial?: DecisionView;
  botName: NameOfBot;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const view = useDecisionCard(decisionId, initial);
  const items = view?.review ?? [];
  const [drafts, setDrafts] = useState<Drafts>({});
  const [editing, setEditing] = useState(false);
  const send = useMutation({
    mutationFn: (verdicts: { id: string; verdict: ReviewVerdict; note?: string }[]) =>
      client.company.answerReview({ id: decisionId, verdicts }),
    onSuccess: (answered) => {
      queryClient.setQueryData(
        orpc.company.decision.queryKey({ input: { id: decisionId } }),
        answered,
      );
      refreshDecisionLists(orpc, queryClient);
      tell({
        text: t(
          answered.delivered ? "company.decisions.review.sent" : "company.decisions.notDelivered",
          { bot: botName(answered.bot) },
        ),
      });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      tell({
        tone: "error",
        text:
          error instanceof ORPCError && error.code === "ALREADY_SETTLED"
            ? t("company.decisions.alreadySettled")
            : t("company.decisions.review.failed"),
      });
    },
  });
  return {
    view,
    items,
    waiting: view ? decisionState(view) === "waiting" : true,
    editing,
    toggleEditing: () => setEditing((was) => !was),
    draftOf: (id: string): ReviewDraft => drafts[id] ?? NONE,
    change: (id: string, next: Partial<ReviewDraft>) =>
      setDrafts((was) => ({ ...was, [id]: { ...NONE, ...was[id], ...next } })),
    ready: complete(items, drafts),
    busy: send.isPending,
    /** Gives every option the same verdict. */
    every: (verdict: ReviewVerdict) => send.mutate(items.map((item) => ({ id: item.id, verdict }))),
    sendDrafts: () =>
      send.mutate(
        items.map((item) => {
          const { verdict, note } = drafts[item.id] ?? NONE;
          const said = note.trim();
          return { id: item.id, verdict: verdict ?? "skip", ...(said ? { note: said } : {}) };
        }),
      ),
  };
}
