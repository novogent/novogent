import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Search, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";

/**
 * The board's own search in the bar of its page: a magnifier before New task that opens a field
 * across the bar. `search` and `field` go to the page as they are.
 */
export function useCardSearch(shown: boolean): {
  searched: string;
  search: ReactNode;
  field: ReactNode;
} {
  const { t } = useTranslation();
  const [query, setQuery] = useState<string | null>(null);
  if (!shown) return { searched: "", search: null, field: null };
  if (query === null)
    return {
      searched: "",
      search: (
        <IconButton
          testID="search-cards"
          icon={Search}
          variant="raised"
          label={t("board.search.label")}
          onPress={() => setQuery("")}
        />
      ),
      field: null,
    };
  return {
    searched: query.trim(),
    search: null,
    field: (
      <SearchField
        testID="card-search"
        surface="ground"
        label={t("board.search.label")}
        value={query}
        onChange={setQuery}
        autoFocus
        end={
          <IconButton
            testID="close-search"
            icon={X}
            label={t("board.search.close")}
            onPress={() => setQuery(null)}
          />
        }
      />
    ),
  };
}
