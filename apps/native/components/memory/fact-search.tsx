import { IconButton } from "@novogent/ui-native/components/button";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { X } from "lucide-react-native";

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
    <SearchField
      testID={id}
      surface="ground"
      label={searchLabel}
      value={query}
      onChange={onQueryChange}
      onSubmit={onSearch}
      end={
        searched !== null ? <IconButton icon={X} label={clearLabel} onPress={onClear} /> : undefined
      }
    />
  );
}
