import { useDataPage, useDatasetLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, Loaded } from "@novogent/ui-native/components/states";

import { DatasetSheet } from "@/components/company/data-sheet";
import { useBotNames } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";
import { back } from "@/lib/go";

/** The data the company relies on (ADR-024), what is out of date first, each opening in a sheet. */
export default function DataRoute() {
  const { t } = useTranslation();
  const { list, groups, dataset, open, setOpen, show } = useDataPage();
  const line = useDatasetLine(useBotNames(), useRosterWords().time);
  return (
    <Page title={t("data.title")} intro={t("data.intro")} onBack={() => back("/company")}>
      <Loaded query={list} failed={t("data.loadError")}>
        {() => (
          <>
            {groups.length === 0 ? (
              <EmptyState title={t("data.empty")} body={t("data.emptyDetail")} />
            ) : (
              groups.map(({ stale, rows }) => (
                <ListGroup
                  key={String(stale)}
                  title={t(stale ? "data.stale" : "data.fresh")}
                  footer={stale ? t("data.staleFooter") : undefined}
                >
                  {rows.map((row) => (
                    <Row
                      key={row.id}
                      testID={row.id}
                      title={row.title}
                      {...line(row)}
                      opens
                      onPress={() => show(row)}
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
