import type { LearnedFact, LinkedMemorySpace } from "@novogent/api/schemas/memory";
import { useAboutName, useFactsFailure, useLinkedFacts } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useId } from "react";

import { useBotNames } from "@/lib/use-bot-names";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

import { FactSearchForm } from "./fact-search";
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
  const { search, facts, found, off, shown } = useLinkedFacts(space.id);
  const { searched } = search;
  const failure = useFactsFailure("linked");

  if (off) return null;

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
        <LoadError message={failure(facts.error)} onRetry={() => void facts.refetch()} />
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
            <LoadError message={failure(found.error)} onRetry={() => void found.refetch()} />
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
  const aboutName = useAboutName(useBotNames());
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
