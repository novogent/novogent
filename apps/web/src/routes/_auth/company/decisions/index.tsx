import type { DecisionView } from "@novogent/api/schemas/company";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { Search } from "lucide-react";

import {
  DecisionFilters,
  DecisionRow,
  DecisionSearch,
  useBrowse,
} from "@/components/company/decisions";
import { Page, Section } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/company/decisions/")({
  component: DecisionsScreen,
});

/**
 * Every decision of the company: what waits for a person, then the history with the Bots' own
 * decisions. In the wide frame the list stands beside its first decision, opened by its address.
 */
function DecisionsScreen() {
  return useWide() ? <OpenFirst /> : <PhoneDecisions />;
}

/** The wide frame opens the list's first decision, so the address always names the open one. */
function OpenFirst() {
  const { t } = useTranslation();
  const browse = useBrowse();
  if (browse.status === "loading") return <ListSkeleton label={t("common.loading")} rows={3} />;
  // The list beside says what failed and offers the retry.
  if (browse.status === "error") return null;
  if (!browse.first)
    return (
      <EmptyState>
        {browse.searching
          ? t("company.decisions.foundEmpty")
          : browse.filter === "waiting"
            ? t("company.decisions.waitingEmpty")
            : t("company.decisions.historyEmpty")}
      </EmptyState>
    );
  return (
    <Navigate
      to="/company/decisions/$decisionId"
      params={{ decisionId: browse.first.id }}
      replace
    />
  );
}

/**
 * The phone's list under the large title: search behind the bar's button, the filter, then what
 * waits and what was decided, each in one card.
 */
function PhoneDecisions() {
  const { t } = useTranslation();
  const browse = useBrowse();
  const searching = browse.open || browse.typed !== "";
  return (
    <Page
      title={t("company.decisions.title")}
      intro={t("company.decisions.intro")}
      back={{ to: "/company" }}
      actions={
        <IconButton
          variant="raised"
          label={t("company.decisions.search")}
          data-action="find-decision"
          aria-expanded={searching}
          onClick={() => {
            if (searching) browse.setTyped("");
            browse.setOpen(!searching);
          }}
        >
          <Search aria-hidden />
        </IconButton>
      }
    >
      <div className="flex flex-col gap-4">
        {searching ? <DecisionSearch autoFocus /> : null}
        <DecisionFilters />
        <PhoneList />
      </div>
    </Page>
  );
}

function PhoneList() {
  const { t } = useTranslation();
  const browse = useBrowse();
  if (browse.status === "loading") return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (browse.status === "error")
    return (
      <LoadError
        message={t("company.decisions.loadError")}
        retry={t("common.retry")}
        onRetry={browse.retry}
      />
    );
  return (
    <div className="flex flex-col gap-4.5" aria-live={browse.searching ? "polite" : undefined}>
      {browse.searching ? (
        <Group
          title={t("company.decisions.found")}
          empty={t("company.decisions.foundEmpty")}
          rows={[...browse.waiting, ...browse.decided]}
        />
      ) : (
        <>
          {browse.filter === "decided" ? null : (
            <Group
              title={t("company.decisions.waiting")}
              aside={browse.counts.waiting}
              empty={t("company.decisions.waitingEmpty")}
              rows={browse.waiting}
            />
          )}
          {browse.filter === "waiting" ? null : (
            <Group
              title={t("company.decisions.history")}
              empty={t("company.decisions.historyEmpty")}
              rows={browse.decided}
            />
          )}
        </>
      )}
      {browse.older.shown ? (
        <div className="flex justify-center">
          <Button name="older-decisions" busy={browse.older.busy} onClick={browse.older.load}>
            {t("company.decisions.older")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Group({
  title,
  aside,
  empty,
  rows,
}: {
  title: string;
  aside?: number;
  empty: string;
  rows: DecisionView[];
}) {
  return (
    <Section title={title} aside={aside}>
      {rows.length === 0 ? (
        <p className="card px-4 py-3.5 text-footnote text-pretty text-ink-2">{empty}</p>
      ) : (
        <ul className="card py-1">
          {rows.map((view) => (
            <DecisionRow key={view.id} view={view} />
          ))}
        </ul>
      )}
    </Section>
  );
}
