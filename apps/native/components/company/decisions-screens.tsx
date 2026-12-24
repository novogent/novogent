import type { DecisionView } from "@novogent/api/schemas/company";
import { useBrowse, useDecision, useDecisionGroups } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Search } from "lucide-react-native";
import { type ReactNode, useEffect } from "react";
import { View } from "react-native";

import { useWide } from "@/lib/device";
import { back, swap } from "@/lib/go";

import {
  DecisionDetail,
  DecisionFilters,
  DecisionLoaded,
  DecisionPaneRow,
  decisionPath,
  DecisionRow,
  DecisionSearch,
  useDecisionWords,
} from "./decisions";

/** The list's groups, what waits first, each decision drawn by `row`. */
function Groups({ row }: { row: (view: DecisionView) => ReactNode }) {
  const { t } = useTranslation();
  const browse = useBrowse();
  const groups = useDecisionGroups(browse);
  if (browse.status === "loading") return <ListSkeleton rows={4} />;
  if (browse.status === "error")
    return <LoadError message={t("company.decisions.loadError")} onRetry={browse.retry} />;
  return (
    <View accessibilityLiveRegion={browse.searching ? "polite" : "none"} className="gap-4.5">
      {groups.map(({ key, title, count, empty, rows }) => (
        <ListGroup key={key} title={title} aside={count === undefined ? undefined : String(count)}>
          {rows.length === 0 ? (
            <Text size="footnote" tone="ink-2" className="px-4 py-3">
              {empty}
            </Text>
          ) : (
            rows.map((view) => <View key={view.id}>{row(view)}</View>)
          )}
        </ListGroup>
      ))}
      {browse.older.shown ? (
        <View className="items-center">
          <Button testID="older-decisions" busy={browse.older.busy} onPress={browse.older.load}>
            {t("company.decisions.older")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** An iPad's page: the list with its search and filter beside the open decision. */
function Beside({
  current,
  onOpen,
  children,
}: {
  current: string | null;
  onOpen: (id: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Page
      title={t("company.decisions.title")}
      intro={t("company.decisions.intro")}
      onBack={() => back("/company")}
      full
    >
      <View className="flex-row items-start gap-4">
        <View className="flex-2 gap-3">
          <DecisionSearch />
          <View className="px-4">
            <DecisionFilters />
          </View>
          <Groups
            row={(view) => (
              <DecisionPaneRow
                view={view}
                current={view.id === current}
                onOpen={() => onOpen(view.id)}
              />
            )}
          />
        </View>
        <View className="flex-3">{children}</View>
      </View>
    </Page>
  );
}

/**
 * Every decision of the company: what waits for a person, then the history with the Bots' own
 * decisions. On an iPad the list stands beside its first decision, opened by its address.
 */
export function DecisionsScreen() {
  return useWide() ? <OpenFirst /> : <PhoneDecisions />;
}

/** An iPad opens the list's first decision, so the address always names the open one. */
function OpenFirst() {
  const { t } = useTranslation();
  const browse = useBrowse();
  const first = browse.status === "ready" ? browse.first?.id : undefined;
  useEffect(() => {
    if (first) swap(decisionPath(first));
  }, [first]);
  return (
    <Beside current={null} onOpen={(id) => swap(decisionPath(id))}>
      {browse.status === "loading" ? (
        <ListSkeleton rows={3} />
      ) : browse.status === "ready" && !browse.first ? (
        <EmptyState
          title={
            browse.searching
              ? t("company.decisions.foundEmpty")
              : browse.filter === "waiting"
                ? t("company.decisions.waitingEmpty")
                : t("company.decisions.historyEmpty")
          }
        />
      ) : null}
    </Beside>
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
      onBack={() => back("/company")}
      actions={
        <IconButton
          testID="find-decision"
          icon={Search}
          variant="raised"
          label={t("company.decisions.search")}
          accessibilityState={{ expanded: searching }}
          onPress={() => {
            if (searching) browse.setTyped("");
            browse.setOpen(!searching);
          }}
        />
      }
    >
      {searching ? <DecisionSearch autoFocus /> : null}
      <DecisionFilters />
      <Groups row={(view) => <DecisionRow view={view} />} />
    </Page>
  );
}

/**
 * One decision by its address: beside the list on an iPad, where another row changes the open one
 * in place (`onOpen`), a page of its own on a phone with Back to the list.
 */
export function DecisionScreen({
  decisionId,
  onOpen,
}: {
  decisionId: string;
  onOpen: (id: string) => void;
}) {
  return useWide() ? (
    <Beside current={decisionId} onOpen={onOpen}>
      <DecisionBeside key={decisionId} decisionId={decisionId} />
    </Beside>
  ) : (
    <DecisionPage key={decisionId} decisionId={decisionId} />
  );
}

/** The open decision beside the list, shown from the list's copy while its own read runs. */
function DecisionBeside({ decisionId }: { decisionId: string }) {
  const browse = useBrowse();
  const listed = [...browse.waiting, ...browse.decided].find((view) => view.id === decisionId);
  const decision = useDecision(decisionId, listed);
  return (
    <DecisionLoaded decision={decision}>{(view) => <DecisionDetail view={view} />}</DecisionLoaded>
  );
}

function DecisionPage({ decisionId }: { decisionId: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const decision = useDecision(decisionId);
  const view = decision.data;
  return (
    <Page
      title={view ? words.title(view) : t("company.decisions.detailTitle")}
      onBack={() => back("/company/decisions")}
    >
      <DecisionLoaded decision={decision}>
        {(loaded) => <DecisionDetail view={loaded} titled={false} />}
      </DecisionLoaded>
    </Page>
  );
}
