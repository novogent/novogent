import type { LearnedFact } from "@novogent/api/schemas/memory";
import { IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { ORPCError } from "@orpc/client";
import { Search, X } from "lucide-react";
import { useState } from "react";

/** Whether memory is off for this installation, so the screen can hide its memory sections. */
export const isMemoryOff = (error: unknown) =>
  error instanceof ORPCError && error.code === "MEMORY_OFF";

/** First page and next-page rule shared by the paginated fact lists. */
export const FACT_FIRST_PAGE = 1;
export const nextFactPage = (last: { pages: number }, all: unknown[]) =>
  all.length < last.pages ? all.length + 1 : undefined;

/** Query retry and error ownership shared by the fact lists and their searches. */
export const factRetry = (count: number, error: unknown) => !isMemoryOff(error) && count < 1;
export const FACT_QUERY_META = { ownErrorState: true } as const;

/** Search box state for a fact list: the typed query and the words being searched. */
export function useFactSearch() {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  return {
    query,
    searched,
    change: (value: string) => {
      setQuery(value);
      if (!value) setSearched(null);
    },
    search: () => {
      const words = query.trim();
      setSearched(words ? words : null);
    },
    clear: () => {
      setQuery("");
      setSearched(null);
    },
  };
}

/** The facts to show for the current search, or the loaded pages when no search is active. */
export function shownFacts(
  facts: { pages: { facts: LearnedFact[] }[] } | undefined,
  found: { facts: LearnedFact[] } | undefined,
  searched: string | null,
): LearnedFact[] {
  return searched !== null
    ? (found?.facts ?? [])
    : (facts?.pages.flatMap((page) => page.facts) ?? []);
}

/** The search box shared by a memory's facts and a linked workspace's facts. */
export function FactSearchForm({
  id,
  query,
  searched,
  onQueryChange,
  onSearch,
  onClear,
  searchLabel,
  clearLabel,
}: {
  id: string;
  query: string;
  searched: string | null;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
  onClear: () => void;
  searchLabel: string;
  clearLabel: string;
}) {
  return (
    <form
      role="search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
    >
      <label className="sr-only" htmlFor={id}>
        {searchLabel}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-ink-3"
      />
      <Input
        id={id}
        type="search"
        value={query}
        enterKeyHint="search"
        autoComplete="off"
        maxLength={500}
        placeholder={searchLabel}
        onChange={(event) => onQueryChange(event.target.value)}
        className="ps-11 pe-12 [&::-webkit-search-cancel-button]:hidden"
      />
      {searched !== null ? (
        <IconButton
          size="md"
          onClick={onClear}
          label={clearLabel}
          className="absolute inset-y-0 end-1 my-auto text-ink-3"
        >
          <X aria-hidden />
        </IconButton>
      ) : null}
    </form>
  );
}
