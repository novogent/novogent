import { maskOf, type IconList } from "@novogent/api/schemas/icons";
import { findIn } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { Select } from "@novogent/ui/components/select";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { memo, useDeferredValue, useMemo, useState, type KeyboardEvent } from "react";

import { AppIcon } from "@/components/apps/app-icon";
import { Sheet } from "@/components/bot-page/sheet";
import { LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { chooseTopicIcon, useIconTarget } from "./icon-target";
import { useTopicActions, useTopicName } from "./use-topics";

type Category = IconList[number];

const ALL = "all";
/** A row of the grid with the gap under it, in pixels. */
const ROW = 48;
/** Icons in a row of the sheet at its narrowest: how high an undrawn category is guessed to be. */
const PER_ROW = 7;

/** Chooses a topic's icon from the whole set, by category; a press gives it to the topic at once. */
export function TopicIconSheet() {
  const target = useIconTarget();
  return target ? <Picker key={target.topic.id} {...target} /> : null;
}

function Picker({ botId, topic }: NonNullable<ReturnType<typeof useIconTarget>>) {
  const { t, i18n } = useTranslation();
  const name = useTopicName()(topic);
  const actions = useTopicActions(botId);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [walked, setWalked] = useState<string | null>(null);
  const language = (i18n.resolvedLanguage ?? i18n.language).startsWith("tr") ? "tr" : "en";
  // The set changes only with the server's version, which reloads the page.
  const list = useQuery({
    ...orpc.topics.icons.queryOptions({ input: { language } }),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const words = useDeferredValue(query.trim());
  const shown = useMemo(
    () =>
      (list.data ?? []).flatMap((each): Category[] => {
        if (category !== ALL && each.id !== category) return [];
        if (!words) return [each];
        const icons = each.icons.filter((icon) => findIn(icon.words, words).length > 0);
        return icons.length ? [{ ...each, icons }] : [];
      }),
    [list.data, category, words],
  );
  const current = topic.icon?.name ?? null;
  const has = (icon: string | null) =>
    shown.some(({ icons }) => icons.some((each) => each.name === icon));
  // The grid's one tab stop: where the arrows went, else the topic's own icon, else the first.
  const reachable =
    [walked, current].find((icon) => icon !== null && has(icon)) ?? shown[0]?.icons[0]?.name;

  const close = () => {
    chooseTopicIcon(null);
    // The menu's button may have gone with its panel; the topic's own row takes the focus then.
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const id = CSS.escape(topic.id);
      document
        .querySelector<HTMLElement>(`[data-row-topic="${id}"], [data-menu="topics"]`)
        ?.focus();
    });
  };
  const choose = (icon: string | null) => {
    close();
    if (icon !== current) void actions.setIcon(topic, icon);
  };
  const none = words !== "" && list.isSuccess && shown.length === 0;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      width="wide"
      title={t("topics.iconFor", { name })}
      action={
        current ? (
          <Button variant="quiet" data-action="no-topic-icon" onClick={() => choose(null)}>
            {t("topics.noIcon")}
          </Button>
        ) : undefined
      }
    >
      <div className="sticky -top-1 z-10 -mx-1 -mt-1 flex flex-col gap-2 bg-elevated px-1 pt-1 pb-3 min-[900px]:flex-row">
        <SearchField
          label={t("topics.findIcon")}
          value={query}
          onChange={setQuery}
          onSubmit={() => {
            const first = shown[0]?.icons[0];
            if (words && first) choose(first.name);
          }}
          className="flex-1 bg-fill-1 shadow-none max-[899px]:flex-none"
        />
        <Select
          aria-label={t("topics.iconCategory")}
          data-action="icon-category"
          value={category}
          onValueChange={setCategory}
          options={[
            { value: ALL, label: t("topics.allIcons") },
            ...(list.data ?? []).map(({ id, name: label }) => ({ value: id, label })),
          ]}
          className="min-h-11 compact:min-h-10 min-[900px]:w-56"
        />
      </div>
      <p role="status" className={none ? "pt-1 text-footnote text-ink-2" : "sr-only"}>
        {none ? t("topics.noIconFound", { query: words }) : ""}
      </p>
      {list.isPending ? (
        <SkeletonGroup
          label={t("topics.icon")}
          className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] justify-items-center gap-1"
        >
          {Array.from({ length: 48 }, (_, index) => (
            <Skeleton key={index} className="size-11 rounded-lg" />
          ))}
        </SkeletonGroup>
      ) : list.isError ? (
        <LoadError message={t("topics.iconsFailed")} onRetry={() => void list.refetch()} />
      ) : (
        <div onKeyDown={(event) => walk(event, setWalked)}>
          {shown.map((each) => (
            <IconGroup
              key={each.id}
              category={each}
              chosen={each.icons.some((icon) => icon.name === current) ? current : null}
              reachable={each.icons.some((icon) => icon.name === reachable) ? reachable : null}
              onChoose={choose}
            />
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** One category. The browser draws it as it comes near the view, so the whole set opens at once. */
const IconGroup = memo(
  function IconGroup({
    category,
    chosen,
    reachable,
    onChoose,
  }: {
    category: Category;
    chosen: string | null;
    reachable: string | null | undefined;
    onChoose: (icon: string) => void;
  }) {
    const height = Math.ceil(category.icons.length / PER_ROW) * ROW + ROW;
    return (
      <section
        data-icon-category={category.id}
        aria-labelledby={`icons-${category.id}`}
        className="pb-4 [content-visibility:auto]"
        style={{ containIntrinsicBlockSize: `auto ${height}px` }}
      >
        <h3 id={`icons-${category.id}`} className="pb-1.5 text-footnote font-semibold text-ink-2">
          {category.name}
        </h3>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
          {category.icons.map(({ name, words, body }) => {
            const label = words.split(",", 1)[0];
            return (
              <li key={name} className="grid place-items-center">
                <button
                  type="button"
                  data-topic-icon={name}
                  aria-pressed={chosen === name}
                  aria-label={label}
                  title={label}
                  tabIndex={reachable === name ? 0 : -1}
                  onClick={() => onChoose(name)}
                  className="pressable grid size-11 scroll-mt-32 place-items-center rounded-lg text-ink-2 hover:bg-fill-1 hover:text-ink aria-pressed:bg-highlight aria-pressed:text-highlight-ink"
                >
                  <AppIcon mask={maskOf(body)} className="size-5" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  },
  // `onChoose` is new on every keystroke and does the same each time.
  (before, after) =>
    before.category === after.category &&
    before.chosen === after.chosen &&
    before.reachable === after.reachable,
);

/** Arrows move through the grid: left and right by one, up and down to the icon nearest in line. */
function walk(event: KeyboardEvent<HTMLElement>, onWalk: (icon: string) => void): void {
  const from = (event.target as Element).closest<HTMLElement>("[data-topic-icon]");
  if (!from) return;
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-topic-icon]")];
  const at = all.indexOf(from);
  const line = (step: 1 | -1) => {
    const start = from.getBoundingClientRect();
    let best: HTMLElement | undefined;
    let row: number | undefined;
    let gap = Number.POSITIVE_INFINITY;
    for (let next = at + step; all[next]; next += step) {
      const place = all[next]?.getBoundingClientRect();
      if (!place || Math.abs(place.top - start.top) < 1) continue;
      row ??= place.top;
      if (Math.abs(place.top - row) >= 1) break;
      const away = Math.abs(place.left - start.left);
      if (away < gap) [best, gap] = [all[next], away];
    }
    return best;
  };
  const forward = getComputedStyle(from).direction === "rtl" ? -1 : 1;
  const to =
    event.key === "ArrowRight"
      ? all[at + forward]
      : event.key === "ArrowLeft"
        ? all[at - forward]
        : event.key === "ArrowDown"
          ? line(1)
          : event.key === "ArrowUp"
            ? line(-1)
            : event.key === "Home"
              ? all[0]
              : event.key === "End"
                ? all.at(-1)
                : undefined;
  if (!to?.dataset.topicIcon) return;
  event.preventDefault();
  onWalk(to.dataset.topicIcon);
  to.focus();
}
