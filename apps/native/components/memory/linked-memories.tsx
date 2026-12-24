import type { LearnedFact, LinkedMemorySpace } from "@novogent/api/schemas/memory";
import { useAboutName, useFactsFailure, useLinkedFacts } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useBotNames } from "@/components/company/rule-change";

import { FactSearchForm } from "./fact-search";
import { useMemoryService } from "./use-memory-service";

/**
 * Read-only memories linked from other computers, such as the CEO's installation reading staff
 * computers. Each linked workspace gets its own searchable list; nothing here can be changed.
 */
export function LinkedMemories() {
  const { t } = useTranslation();
  const spaces = useMemoryService().data?.spaces?.linked ?? [];
  if (spaces.length === 0) return null;
  return (
    <View className="gap-6">
      <View className="gap-1 px-1">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
          {t("memory.linked.title")}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("memory.linked.note")}
        </Text>
      </View>
      {spaces.map((space) => (
        <LinkedSpaceFacts key={space.id} space={space} />
      ))}
    </View>
  );
}

function LinkedSpaceFacts({ space }: { space: LinkedMemorySpace }) {
  const { t } = useTranslation();
  const { search, facts, found, off, shown } = useLinkedFacts(space.id);
  const { searched } = search;
  const failure = useFactsFailure("linked");

  if (off) return null;

  return (
    <View testID={`linked-memory-${space.id}`} className="gap-3">
      <View className="gap-0.5 px-1">
        <Text strong accessibilityRole="header">
          {space.label}
        </Text>
        <Text size="footnote" tone="ink-2">
          {space.workspace}
        </Text>
      </View>
      {facts.isPending ? (
        <ListSkeleton />
      ) : facts.isError ? (
        <LoadError message={failure(facts.error)} onRetry={() => void facts.refetch()} />
      ) : (
        <>
          <FactSearchForm
            id={`linked-search-${space.id}`}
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
            <EmptyState
              title={
                searched !== null
                  ? t("memory.linked.noResults", { query: searched })
                  : t("memory.linked.empty")
              }
            />
          ) : (
            shown.map((fact) => <LinkedFactCard key={fact.id} fact={fact} />)
          )}
          {searched === null && facts.hasNextPage ? (
            <View className="items-center">
              <Button busy={facts.isFetchingNextPage} onPress={() => void facts.fetchNextPage()}>
                {t("memory.linked.older")}
              </Button>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

function LinkedFactCard({ fact }: { fact: LearnedFact }) {
  const { t } = useTranslation();
  const aboutName = useAboutName(useBotNames());
  return (
    <Card className="gap-0.5 px-4 py-3">
      {fact.about ? (
        <Text size="footnote" tone="ink-2">
          {t("memory.learned.about", { who: aboutName(fact.about) })}
        </Text>
      ) : null}
      <Text selectable>{fact.text}</Text>
    </Card>
  );
}
