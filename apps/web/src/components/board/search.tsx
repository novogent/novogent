import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The board's own search on a phone, where its drawing puts it in the bar: a magnifier before New
 * task that opens a field across the bar. Escape clears the words, then closes the field, and
 * closing hands focus back to the magnifier. `search` and `field` go to the page as they are.
 */
export function useCardSearch(shown: boolean): {
  searched: string;
  search: ReactNode;
  field: ReactNode;
} {
  const { t } = useTranslation();
  const [query, setQuery] = useState<string | null>(null);
  const disc = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);
  const open = shown && query !== null;
  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) disc.current?.focus();
    wasOpen.current = open;
  }, [open]);

  if (!shown) return { searched: "", search: false, field: undefined };
  if (query === null) {
    return {
      searched: "",
      search: (
        <IconButton
          ref={disc}
          variant="raised"
          size="lg"
          label={t("board.search.label")}
          data-action="search-cards"
          onClick={() => setQuery("")}
        >
          <Search aria-hidden strokeWidth={1.85} className="size-5 flex-none" />
        </IconButton>
      ),
      field: undefined,
    };
  }
  return {
    searched: query.trim(),
    search: false,
    field: (
      <SearchField
        inputRef={input}
        name="card-search"
        label={t("board.search.label")}
        value={query}
        onChange={setQuery}
        onEscape={() => setQuery(null)}
        className="w-full"
        end={
          <IconButton
            variant="quiet"
            size="sm"
            label={t("board.search.close")}
            data-action="close-search"
            onClick={() => setQuery(null)}
          >
            <X aria-hidden />
          </IconButton>
        }
      />
    ),
  };
}
