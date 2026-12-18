import { memberOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { LearnedFacts, MemoryOffState } from "@/components/memory/learned-facts";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { Page } from "@/components/page";
import { EmptyState, ListSkeleton, Loaded, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/memory_/team/$lead")({
  component: TeamMemoryScreen,
});

/**
 * What every Bot in one team knows (ADR-024's team, ADR-026's memory), by the lead's member key.
 * A member who no longer leads a team keeps what its team remembered here, read by no Bot.
 */
function TeamMemoryScreen() {
  const { lead } = Route.useParams();
  const { t } = useTranslation();
  const service = useMemoryService();
  const botName = useBotNames();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const parts = memberOf(lead);
  const member = chart.data?.members.find((each) => each.key === lead);
  const name =
    parts?.kind === "bot"
      ? botName(parts.ref)
      : (member?.name ?? (chart.isPending ? null : t("memory.team.someone")));
  const leading = chart.data ? chart.data.teams.includes(lead) : true;

  return (
    <Page
      title={name ? t("memory.team.title", { name }) : t("memory.team.plain")}
      intro={name ? t("memory.team.intro", { name }) : undefined}
      back={{ to: "/company/memory" }}
    >
      {parts === null ? (
        <EmptyState id="team-memory-missing">{t("memory.team.missing")}</EmptyState>
      ) : (
        <Loaded query={service} failed={t("memory.learned.loadFailed")}>
          {(service) =>
            !service.on ? (
              <MemoryOffState />
            ) : name === null ? (
              <ListSkeleton label={t("common.loading")} />
            ) : (
              <>
                {leading ? null : (
                  <Notice role="status" id="team-memory-not-leading">
                    {t("memory.team.notLeading", { name })}
                  </Notice>
                )}
                <LearnedFacts memory={`team:${lead}`} kind="team" name={name} />
              </>
            )
          }
        </Loaded>
      )}
    </Page>
  );
}
