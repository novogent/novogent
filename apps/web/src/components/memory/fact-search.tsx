import { IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Search, X } from "lucide-react";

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
