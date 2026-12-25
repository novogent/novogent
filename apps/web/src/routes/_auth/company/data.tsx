import { useDataPage, useDatasetLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { Database } from "lucide-react";

import { DatasetSheet } from "@/components/company/data-sheet";
import { IconDisc } from "@/components/icon-disc";
import { Page } from "@/components/page";
import { useRosterWords } from "@/components/roster/words";
import { ButtonRow, ListGroup } from "@/components/settings/list";
import { EmptyState, Loaded } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

export const Route = createFileRoute("/_auth/company/data")({ component: DataScreen });

/** The data the company relies on (ADR-024), what is out of date first, each opening in a sheet. */
function DataScreen() {
  const { t } = useTranslation();
  const { list, groups, dataset, open, setOpen, show } = useDataPage();
  const line = useDatasetLine(useBotNames(), useRosterWords().time);
  return (
    <Page title={t("data.title")} intro={t("data.intro")} back={{ to: "/company" }}>
      <Loaded query={list} failed={t("data.loadError")}>
        {() => (
          <>
            {groups.length === 0 ? (
              <EmptyState
                id="data-empty"
                art={<IconDisc icon={Database} />}
                title={t("data.empty")}
              >
                {t("data.emptyDetail")}
              </EmptyState>
            ) : (
              groups.map(({ stale, rows }) => (
                <ListGroup
                  key={String(stale)}
                  title={t(stale ? "data.stale" : "data.fresh")}
                  footer={stale ? t("data.staleFooter") : undefined}
                >
                  {rows.map((row) => (
                    <ButtonRow
                      key={row.id}
                      id={row.id}
                      chevron
                      title={row.title}
                      {...line(row)}
                      onClick={() => show(row)}
                    />
                  ))}
                </ListGroup>
              ))
            )}
            <DatasetSheet dataset={dataset} open={open} onOpenChange={setOpen} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
