import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { createFileRoute, Outlet, useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";

import {
  DecisionBrowseProvider,
  DecisionFilters,
  DecisionPaneRow,
  DecisionSearch,
  useBrowse,
  useDecisionBrowse,
} from "@/components/company/decisions";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { ListSkeleton, LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/company/decisions")({
  component: DecisionsLayout,
});

/**
 * Every decision of the company. The list's search and filter live here, so they hold while a
 * decision opens and closes. On a phone the list and each decision are pages of their own; in the
 * wide frame the list stands beside the open decision.
 */
function DecisionsLayout() {
  const wide = useWide();
  const { decisionId } = useParams({ strict: false });
  const browse = useDecisionBrowse({ enabled: wide || decisionId === undefined });
  return (
    <DecisionBrowseProvider value={browse}>
      {wide ? <WideDecisions /> : <Outlet />}
    </DecisionBrowseProvider>
  );
}

function WideDecisions() {
  const { t } = useTranslation();
  return (
    <Page
      title={t("company.decisions.title")}
      intro={t("company.decisions.intro")}
      aside={<DecisionSearch className="w-75" />}
      width="wide"
    >
      <div className="grid grid-cols-[minmax(16rem,2fr)_minmax(0,3fr)] items-start gap-4 min-[1240px]:grid-cols-[25.25rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <DecisionFilters />
          <PaneList />
        </div>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </Page>
  );
}

/** The list beside the open decision: one card, what waits first, then what was decided. */
function PaneList() {
  const { t } = useTranslation();
  const browse = useBrowse();
  if (browse.status === "loading") return <ListSkeleton rows={6} />;
  if (browse.status === "error")
    return (
      <LoadError
        message={t("company.decisions.loadError")}
        retry={t("common.retry")}
        onRetry={browse.retry}
      />
    );

  const groups: {
    key: string;
    title: string;
    aside?: ReactNode;
    empty: string;
    rows: typeof browse.waiting;
  }[] = browse.searching
    ? [
        {
          key: "found",
          title: t("company.decisions.found"),
          empty: t("company.decisions.foundEmpty"),
          rows: [...browse.waiting, ...browse.decided],
        },
      ]
    : [
        ...(browse.filter === "decided"
          ? []
          : [
              {
                key: "waiting",
                title: t("company.decisions.waiting"),
                aside: browse.counts.waiting,
                empty: t("company.decisions.waitingEmpty"),
                rows: browse.waiting,
              },
            ]),
        ...(browse.filter === "waiting"
          ? []
          : [
              {
                key: "decided",
                title: t("company.decisions.history"),
                empty: t("company.decisions.historyEmpty"),
                rows: browse.decided,
              },
            ]),
      ];

  return (
    <section
      aria-label={t("company.decisions.title")}
      aria-live={browse.searching ? "polite" : undefined}
      className="card px-1.5 pt-0.5 pb-1.5"
    >
      {groups.map((group, index) => (
        <div key={group.key} className={index > 0 ? "mt-1" : undefined}>
          <h2 className="flex h-8 items-baseline justify-between gap-3 px-3 pt-2 text-footnote font-medium text-ink-3">
            <span className="truncate">{group.title}</span>
            {group.aside !== undefined ? (
              <span className="shrink-0 tabular-nums">{group.aside}</span>
            ) : null}
          </h2>
          {group.rows.length === 0 ? (
            <p className="px-3 pt-1 pb-3 text-footnote text-pretty text-ink-2 compact:text-subhead">
              {group.empty}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {group.rows.map((view) => (
                <DecisionPaneRow key={view.id} view={view} />
              ))}
            </ul>
          )}
        </div>
      ))}
      {browse.older.shown ? (
        <div className="flex justify-center pt-2">
          <Button
            name="older-decisions"
            size="sm"
            busy={browse.older.busy}
            onClick={browse.older.load}
          >
            {t("company.decisions.older")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
