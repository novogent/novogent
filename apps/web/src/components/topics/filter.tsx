import type { Topic } from "@novogent/api/schemas/topics";
import { findIn } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui/components/search-field";
import { useState } from "react";

import { useTopicName } from "./use-topics";

/** A list of more topics than this has a field that narrows it. */
const FILTER_FROM = 8;

/**
 * Narrows a Bot's topics by name as the person types. `shown` is what is left, `keeps` narrows
 * another list, the archived ones, by the same words, and `offered` says whether to draw the field.
 */
export function useTopicFilter(topics: readonly Topic[]) {
  const name = useTopicName();
  const [query, setQuery] = useState("");
  const words = query.trim();
  const keeps = (topic: Topic) => !words || findIn(name(topic), words).length > 0;
  return {
    query,
    setQuery,
    words,
    keeps,
    shown: topics.filter(keeps),
    offered: topics.length > FILTER_FROM || query !== "",
  };
}

/** The field over a long list of topics, and a line when no topic has the words. */
export function TopicFilter({
  filter,
  onSubmit,
  className,
}: {
  filter: ReturnType<typeof useTopicFilter>;
  /** Enter in the field. */
  onSubmit?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!filter.offered) return null;
  return (
    <div
      data-topic-filter
      className={className}
      // The first Escape clears the words; whatever the list stands in closes on the next one.
      onKeyDown={(event) => {
        if (event.key === "Escape" && filter.query) event.stopPropagation();
      }}
    >
      <SearchField
        label={t("topics.filter")}
        value={filter.query}
        onChange={filter.setQuery}
        {...(onSubmit ? { onSubmit } : {})}
      />
      <p
        role="status"
        className={
          filter.words && !filter.shown.length ? "px-3.5 pt-3 text-footnote text-ink-2" : "sr-only"
        }
      >
        {!filter.words
          ? ""
          : filter.shown.length
            ? t("topics.count", { count: filter.shown.length })
            : t("topics.noneFound", { query: filter.words })}
      </p>
    </div>
  );
}
