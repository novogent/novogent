import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import type { UseQueryResult } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

/** What a store says around its search: `abilities.hub` or `abilities.plugins.store`. */
type Words = "abilities.hub" | "abilities.plugins.store";

/** Searching a store of know-how or plugins from a sheet, and the page of the one picked. */
export function StoreSearch<T>({
  id,
  words,
  term,
  onSearch,
  results,
  rowOf,
  onPick,
}: {
  id: string;
  words: Words;
  /** What was searched; empty before the first search. */
  term: string;
  onSearch: (term: string) => void;
  results: UseQueryResult<T[]>;
  rowOf: (item: T) => { key: string; title: string; description: string; note: string };
  onPick: (item: T) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(term);
  const said = (text: string, failed = false) => (
    <Text
      size="subhead"
      tone={failed ? "danger" : "ink-2"}
      accessibilityLiveRegion="polite"
      className="px-1"
    >
      {text}
    </Text>
  );
  return (
    <View className="gap-4">
      <SearchField
        testID={`${id}-search`}
        label={t(`${words}.search`)}
        value={draft}
        onChange={(text) => setDraft(text.slice(0, 100))}
        onSubmit={() => onSearch(draft.trim())}
      />
      {term === "" ? (
        said(t(`${words}.hint`))
      ) : results.isPending ? (
        <>
          {said(t(`${words}.searching`))}
          <ListSkeleton rows={4} />
        </>
      ) : results.isError ? (
        said(t(`${words}.searchFailed`), true)
      ) : results.data.length === 0 ? (
        said(t(`${words}.noMatch`, { query: term }))
      ) : (
        <ListGroup>
          {results.data.map((item) => {
            const { key, title, description, note } = rowOf(item);
            return (
              <Row
                key={key}
                testID={`${id}-result`}
                title={title}
                subtitle={[description, note].filter(Boolean).join(" · ") || undefined}
                opens
                onPress={() => onPick(item)}
              />
            );
          })}
        </ListGroup>
      )}
    </View>
  );
}

/** The page of one thing from a store: the way back, its name and what is known about it. */
export function StoreItem({
  back,
  onBack,
  title,
  children,
}: {
  back: string;
  onBack: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-4">
      <View className="items-start">
        <Button testID="store-back" variant="quiet" icon={ChevronLeft} onPress={onBack}>
          {back}
        </Button>
      </View>
      <Text size="title" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}
