import type {
  PrivateChoice,
  PrivateCount,
  PrivateFind,
  ReviewTemplateInput,
} from "@novogent/api/schemas/templates";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";

/** A find with what stands in for it in the shared copy; `kept` leaves it as it is. */
export interface ReviewedFind extends PrivateFind {
  replacement: string;
  kept: boolean;
}

/** What each find does to the copy, as the server takes it. */
export const choicesOf = (finds: readonly ReviewedFind[]): PrivateChoice[] =>
  finds.map(({ id, kind, kept, replacement }) => ({
    id,
    replacement: kept && kind !== "key" ? null : replacement.trim(),
  }));

/** "2 email addresses and 1 folder", of what was replaced in a shared copy; null for nothing. */
export function useReplacedWords() {
  const { t, i18n } = useTranslation();
  return (counts: readonly PrivateCount[]): string | null =>
    counts.length === 0
      ? null
      : joinList(
          counts.map(({ kind, count }) => t(`botEditor.share.review.count.${kind}`, { count })),
          i18n.language,
        );
}

/**
 * The search for private details before a Bot's link is made. Every find comes with the words that
 * would replace it, so making the link accepts them all and a person only touches the exceptions.
 */
export function useShareReview() {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const [finds, setFinds] = useState<readonly ReviewedFind[] | null>(null);
  const search = useMutation({
    mutationFn: (input: ReviewTemplateInput) => client.templates.review(input),
    onSuccess: (found) =>
      setFinds(
        found.length === 0
          ? null
          : found.map((find) => ({
              ...find,
              replacement: t(`botEditor.share.review.mark.${find.kind}`),
              kept: false,
            })),
      ),
    onError: () => tell({ tone: "error", text: t("botEditor.share.failed") }),
  });
  const change = (id: string, next: Partial<Pick<ReviewedFind, "replacement" | "kept">>) =>
    setFinds((was) => was?.map((find) => (find.id === id ? { ...find, ...next } : find)) ?? null);
  return {
    finds,
    searching: search.isPending,
    /** Reads the finds, then says whether there are any. */
    search: (input: ReviewTemplateInput, done?: (any: boolean) => void) =>
      search.mutate(input, { onSuccess: (found) => done?.(found.length > 0) }),
    change,
    clear: () => setFinds(null),
    /** Whether the server refused a link because the Bot's texts changed since they were read. */
    outOfDate: (error: unknown) => error instanceof ORPCError && error.code === "DETAILS_UNDECIDED",
  };
}
