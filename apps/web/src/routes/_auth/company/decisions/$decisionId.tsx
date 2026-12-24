import { useBrowse, useDecision } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { DecisionDetail, DecisionLoaded, useDecisionWords } from "@/components/company/decisions";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";

export const Route = createFileRoute("/_auth/company/decisions/$decisionId")({
  component: DecisionScreen,
});

/**
 * One decision by its address: beside the list in the wide frame, a page of its own on a phone
 * with Back to the list.
 */
function DecisionScreen() {
  const { decisionId } = Route.useParams();
  return useWide() ? (
    <DecisionBeside key={decisionId} decisionId={decisionId} />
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
      back={{ to: "/company/decisions" }}
    >
      <DecisionLoaded decision={decision}>
        {(loaded) => <DecisionDetail view={loaded} titled={false} />}
      </DecisionLoaded>
    </Page>
  );
}
