import type { Section } from "@novogent/api/schemas/roster";
import { keptBy, type RosterFace, type RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FilterPills } from "@novogent/ui/components/filter-pills";

/** Which cards the All Bots page keeps: every Bot, the Bots in one state, or one section's. */
export type BotsFilter = "all" | "working" | "waiting" | "idle" | `section:${string}`;

const RESTING: ReadonlySet<RosterFace> = new Set(["idle", "done"]);

export const sectionFilter = (id: string) => `section:${id}` as const;

/** Whether a Bot's card stays under the filter; an unreachable Bot is in no state's. */
export function keeps(filter: BotsFilter, row: RosterRow): boolean {
  if (filter === "all") return true;
  if (filter === "working" || filter === "waiting") return keptBy(filter, row.face);
  if (filter === "idle") return RESTING.has(row.face);
  return row.sectionId === filter.slice("section:".length);
}

/**
 * The wide frame's filters over the cards: All, Working, Waiting and Idle, then after a hairline
 * one pill per section that holds a Bot, each with how many of `rows` it keeps. Pressing the chosen
 * pill again shows every Bot.
 */
export function BotFilters({
  rows,
  sections,
  value,
  onChange,
}: {
  rows: readonly RosterRow[];
  sections: readonly Section[];
  value: BotsFilter;
  onChange: (filter: BotsFilter) => void;
}) {
  const { t } = useTranslation();
  const count = (filter: BotsFilter) => rows.filter((row) => keeps(filter, row)).length;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <FilterPills
        label={t("bots.filter.states")}
        value={value}
        onChange={onChange}
        options={[
          { value: "all", label: t("roster.filter.all"), count: rows.length },
          {
            value: "working",
            label: t("roster.filter.working"),
            count: count("working"),
            dot: "success",
          },
          {
            value: "waiting",
            label: t("roster.filter.waiting"),
            count: count("waiting"),
            dot: "warning",
          },
          { value: "idle", label: t("botState.idle"), count: count("idle"), dot: "quiet" },
        ]}
      />
      {sections.length > 0 ? (
        <>
          <span aria-hidden className="mx-1.5 h-5 w-px flex-none bg-line" />
          <FilterPills
            label={t("bots.filter.sections")}
            value={value}
            onChange={onChange}
            reset="all"
            options={sections.map((section) => ({
              value: sectionFilter(section.id),
              label: section.name,
              count: count(sectionFilter(section.id)),
            }))}
          />
        </>
      ) : null}
    </div>
  );
}
