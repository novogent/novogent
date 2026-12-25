import type { CardView } from "@novogent/api/schemas/board";
import { useTranslation } from "@novogent/i18n";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useApi } from "./api.ts";
import { useCardChange } from "./board.ts";

/** How long typing rests before the archive is searched, since each search reads the whole of it. */
const TYPED_MS = 250;

/** The archived tasks that hold the typed words, newest first; with none typed, the newest ones. */
export function useArchivedCards(words: string) {
  const { orpc } = useApi();
  const typed = words.trim();
  const [query, setQuery] = useState(typed);
  useEffect(() => {
    const wait = setTimeout(() => setQuery(typed), TYPED_MS);
    return () => clearTimeout(wait);
  }, [typed]);
  return useQuery({
    ...orpc.board.archive.queryOptions({ input: { query } }),
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
}

/** Keeps such a task up next: the choice is written into its history, so the question ends. */
export function useKeepCard({ id, priority }: Pick<CardView, "id" | "priority">) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const change = useCardChange(id);
  const edit = useMutation(
    orpc.board.edit.mutationOptions({
      onSuccess: (card) => {
        change.settle(card);
        tell({ tone: "success", text: t("board.untouched.kept") });
      },
      onError: change.failed,
    }),
  );
  return { pending: edit.isPending, keep: () => edit.mutate({ id, priority }) };
}
