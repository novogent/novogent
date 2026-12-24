import type { useTopicFilter } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { SearchField } from "@novogent/ui/components/search-field";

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
