import { budgetStanding, COMPANY_SCOPE, findIn, type RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { SkeletonGroup } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { useMoney } from "@/components/company/budget";
import { Page } from "@/components/page";
import { BotCard, CARD_GRID, CardSkeletons, NewBotCard } from "@/components/roster/all-bots/card";
import {
  BotFilters,
  keeps,
  sectionFilter,
  type BotsFilter,
} from "@/components/roster/all-bots/filters";
import { BotSummary } from "@/components/roster/all-bots/summary";
import { useBotMachines } from "@/components/roster/machines";
import { RosterEmpty, RosterProblem } from "@/components/roster/states";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/")({
  component: AllBotsScreen,
});

/**
 * Every Bot as a card, the main Bot first and then whoever was talked to last, with this month's
 * spend under the title. Search by name, machine, role or section. In the wide frame, pills keep
 * the Bots in one state or one section. On a phone a card opens the Bot's page; in the
 * wide frame it chooses the Bot for the summary beside the cards. The last card, and New Bot beside
 * the title in the wide frame, make a new Bot.
 */
function AllBotsScreen() {
  const { t } = useTranslation();
  const { roster, layout, wide } = useShell();
  const money = useMoney();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BotsFilter>("all");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });

  const machines = useBotMachines();
  const sectionNames = useMemo(
    () => new Map(roster.sections.map((section) => [section.id, section.name])),
    [roster.sections],
  );
  const searched = query.trim();
  const matched = useMemo(
    () =>
      searched
        ? roster.rows.filter(
            (row) =>
              findIn(searchable(row, sectionNames, machines.get(row.id)?.label), searched).length >
              0,
          )
        : roster.rows,
    [roster.rows, sectionNames, machines, searched],
  );
  const shelves = layout.sections.filter((section) =>
    roster.rows.some((row) => row.sectionId === section.id),
  );
  // A section deleted while its pill was chosen leaves every Bot shown; the phone has no pills.
  const active: BotsFilter =
    wide && (!filter.startsWith("section:") || shelves.some((s) => sectionFilter(s.id) === filter))
      ? filter
      : "all";
  const shown = matched.filter((row) => keeps(active, row));
  const whole = !searched && active === "all";

  const company = budget.data ? budgetStanding(budget.data, COMPANY_SCOPE) : null;
  const spendOf = (row: RosterRow) =>
    budget.data
      ? budgetStanding(budget.data, { botId: row.id, team: null })
      : budget.isError
        ? null
        : undefined;
  const problem =
    roster.status === "offline" || roster.status === "unreachable" ? roster.status : null;
  // The summary belongs to its card: it steps aside while a search or pill hides the card.
  const chosen = wide ? shown.find((row) => row.id === chosenId) : undefined;
  const closeSummary = () => {
    const id = chosenId;
    setChosenId(null);
    if (id) document.querySelector<HTMLElement>(`[data-bot-card="${CSS.escape(id)}"]`)?.focus();
  };

  return (
    <div className="flex items-start">
      <div className="min-w-0 flex-1">
        <Page
          title={t("bots.gallery")}
          // Holds its line while the count loads, so the cards never jump.
          intro={
            <span className="block min-h-5.5 tabular-nums">
              {roster.rows.length > 0 ? t("bots.count", { count: roster.rows.length }) : null}
              {roster.rows.length > 0 && company
                ? ` · ${
                    wide && company.rule
                      ? t("bots.spentOf", {
                          spent: money(company.spentCents),
                          limit: money(company.rule.limitCents),
                        })
                      : t("bots.spent", { spent: money(company.spentCents) })
                  }`
                : null}
            </span>
          }
          back={{ to: "/" }}
          width="wide"
          field={
            <SearchField
              label={t("bots.search.label")}
              placeholder={t(wide ? "bots.search.label" : "bots.search.placeholder")}
              value={query}
              onChange={setQuery}
              className={wide ? "me-1 w-55 flex-none" : "w-full"}
            />
          }
          actions={
            wide && roster.canMake ? (
              <Link
                to="/bots/new"
                className={cn(
                  // The boards draw it at the search pill's 40 px rather than a control height.
                  buttonVariants({ variant: "primary", size: null }),
                  "h-10 gap-1.5 ps-3 pe-4 text-body [&_svg]:size-4.5",
                )}
              >
                <Plus strokeWidth={2} aria-hidden />
                {t("bots.newBot")}
              </Link>
            ) : undefined
          }
        >
          {roster.status === "loading" ? (
            <SkeletonGroup label={t("roster.loading")} className="@container">
              <CardSkeletons wide={wide} />
            </SkeletonGroup>
          ) : problem && roster.rows.length === 0 ? (
            <RosterProblem kind={problem} density="roomy" onRetry={roster.retry} />
          ) : roster.rows.length === 0 ? (
            <RosterEmpty density="roomy" />
          ) : (
            // The phone's cards stand 16 px from the screen's edges, the wide frame's at the column's.
            <div className="-mx-1 @container space-y-4 min-[900px]:mx-0">
              {wide ? (
                <BotFilters rows={matched} sections={shelves} value={active} onChange={setFilter} />
              ) : null}
              {shown.length === 0 ? (
                <p role="status" className="px-4 py-8 text-center text-footnote text-ink-2">
                  {searched
                    ? t("bots.noMatch", { query: searched })
                    : active === "working"
                      ? t("roster.filter.noneWorking")
                      : active === "waiting"
                        ? t("roster.filter.noneWaiting")
                        : t("bots.noneIdle")}
                </p>
              ) : (
                <ul className={CARD_GRID}>
                  {shown.map((row, index) => (
                    <BotCard
                      key={row.id}
                      row={row}
                      machine={machines.get(row.id)}
                      index={index}
                      now={roster.now}
                      spend={spendOf(row)}
                      selected={row.id === chosen?.id}
                      // Pressing the chosen card again puts the summary away.
                      onSelect={
                        wide ? () => setChosenId(row.id === chosen?.id ? null : row.id) : undefined
                      }
                    />
                  ))}
                  {whole && roster.canMake ? <NewBotCard index={shown.length} wide={wide} /> : null}
                </ul>
              )}
            </div>
          )}
        </Page>
      </div>
      {chosen ? (
        <BotSummary
          key={chosen.id}
          row={chosen}
          machine={machines.get(chosen.id)}
          section={chosen.sectionId ? (sectionNames.get(chosen.sectionId) ?? null) : null}
          now={roster.now}
          spend={spendOf(chosen)}
          companyCents={company?.spentCents ?? null}
          onClose={closeSummary}
        />
      ) : null}
    </div>
  );
}

/** A search includes the machine label shown on the card. */
function searchable(
  row: RosterRow,
  sectionNames: ReadonlyMap<string, string>,
  machine: string | undefined,
): string {
  const section = row.sectionId ? sectionNames.get(row.sectionId) : undefined;
  return [row.bot.name, row.bot.description, section, machine].filter(Boolean).join("\n");
}
