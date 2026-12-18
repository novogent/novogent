import type { LearnedFact, LinkedMemorySpace } from "@novogent/api/schemas/memory";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useId } from "react";

import { useBotNames } from "@/lib/use-bot-names";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import {
  FACT_FIRST_PAGE,
  FACT_QUERY_META,
  FactSearchForm,
  factRetry,
  isMemoryOff,
  nextFactPage,
  shownFacts,
  useFactSearch,
} from "./fact-search";
import { useMemoryService } from "./use-memory-service";

/**
 * Read-only memories linked from other computers, such as the CEO's installation reading staff
 * computers. Each linked workspace gets its own searchable list; nothing here can be changed.
 */
export function LinkedMemories() {
  const { t } = useTranslation();
  const service = useMemoryService();
  const spaces = service.data?.spaces?.linked ?? [];
  if (spaces.length === 0) return null;
  return (
    <section aria-labelledby="memory-linked-memories" className="space-y-6">
      <div className="space-y-1 px-4">
        <h2 id="memory-linked-memories" className="text-footnote font-semibold text-ink-2">
          {t("memory.linked.title")}
        </h2>
        <p className="text-footnote text-pretty text-ink-2">{t("memory.linked.note")}</p>
      </div>
      {spaces.map((space) => (
        <LinkedSpaceFacts key={space.id} space={space} />
      ))}
    </section>
  );
}

function LinkedSpaceFacts({ space }: { space: LinkedMemorySpace }) {
  const { t } = useTranslation();
  const headingId = useId();
  const search = useFactSearch();
  const { searched } = search;
  const facts = useInfiniteQuery({
    ...orpc.memory.linkedFacts.infiniteOptions({
      input: (page: number) => ({ space: space.id, page }),
      initialPageParam: FACT_FIRST_PAGE,
      getNextPageParam: nextFactPage,
    }),
    retry: factRetry,
    meta: FACT_QUERY_META,
  });
  const found = useQuery({
    ...orpc.memory.linkedSearch.queryOptions({
      input: { space: space.id, query: searched ?? "" },
    }),
    enabled: searched !== null,
    meta: FACT_QUERY_META,
  });

  if (facts.isError && isMemoryOff(facts.error)) return null;
  const shown = shownFacts(facts.data, found.data, searched);

  return (
    <section aria-labelledby={headingId} className="space-y-3" data-linked-memory={space.id}>
      <div className="space-y-0.5 px-4">
        <h3 id={headingId} className="text-body font-semibold">
          {space.label}
        </h3>
        <p className="text-footnote text-ink-2 [overflow-wrap:anywhere]">{space.workspace}</p>
      </div>
      {facts.isPending ? (
        <ListSkeleton />
      ) : facts.isError ? (
        <LoadError
          message={
            facts.error instanceof ORPCError && facts.error.code === "SERVICE_UNAVAILABLE"
              ? t("memory.linked.unreachable")
              : t("memory.linked.loadFailed")
          }
          onRetry={() => void facts.refetch()}
        />
      ) : (
        <>
          <FactSearchForm
            id={`${headingId}-search`}
            query={search.query}
            searched={searched}
            onQueryChange={search.change}
            onSearch={search.search}
            onClear={search.clear}
            searchLabel={t("memory.linked.search")}
            clearLabel={t("memory.linked.clearSearch")}
          />
          {searched !== null && found.isPending ? (
            <ListSkeleton rows={2} />
          ) : searched !== null && found.isError ? (
            <LoadError
              message={
                found.error instanceof ORPCError && found.error.code === "SERVICE_UNAVAILABLE"
                  ? t("memory.linked.unreachable")
                  : t("memory.linked.loadFailed")
              }
              onRetry={() => void found.refetch()}
            />
          ) : shown.length === 0 ? (
            <EmptyState>
              {searched !== null
                ? t("memory.linked.noResults", { query: searched })
                : t("memory.linked.empty")}
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-2" aria-live="polite">
              {shown.map((fact) => (
                <LinkedFactCard key={fact.id} fact={fact} />
              ))}
            </ul>
          )}
          {searched === null && facts.hasNextPage ? (
            <Button
              onClick={() => void facts.fetchNextPage()}
              busy={facts.isFetchingNextPage}
              className="mx-auto flex"
            >
              {t("memory.linked.older")}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

function LinkedFactCard({ fact }: { fact: LearnedFact }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const aboutName = (about: NonNullable<LearnedFact["about"]>) => {
    if (about.name) return about.name;
    if (about.key.startsWith("bot:")) return botName(about.key.slice(4));
    return t("memory.learned.someone");
  };
  return (
    <li className="card px-4 py-3 text-body whitespace-pre-wrap text-ink select-text [overflow-wrap:anywhere]">
      {fact.about ? (
        <span className="mb-0.5 block text-footnote text-ink-2">
          {t("memory.learned.about", { who: aboutName(fact.about) })}
        </span>
      ) : null}
      {fact.text}
    </li>
  );
}
