import { useMemoryTeams } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { MemberMark } from "@/components/company/organization";
import { LearnedFacts, MemoryOffState } from "@/components/memory/learned-facts";
import { LinkedMemories } from "@/components/memory/linked-memories";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { Page } from "@/components/page";
import { LinkRow, ListGroup } from "@/components/settings/list";
import { ListSkeleton, Loaded, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

export const Route = createFileRoute("/_auth/company/memory")({
  component: CompanyMemoryScreen,
});

/**
 * What every Bot knows about the company (ADR-026): read, add, fix, forget and undo; and under it
 * each team's memory, one page per team of the organization chart.
 */
function CompanyMemoryScreen() {
  const { t } = useTranslation();
  const service = useMemoryService();
  return (
    <Page
      title={t("memory.company.title")}
      intro={t("memory.company.intro")}
      back={{ to: "/company" }}
    >
      <Loaded query={service} failed={t("memory.learned.loadFailed")}>
        {(service) =>
          service.on ? (
            <>
              <LearnedFacts memory="company" kind="company" />
              <Teams />
              <LinkedMemories />
            </>
          ) : (
            <MemoryOffState />
          )
        }
      </Loaded>
    </Page>
  );
}

/** Every team of the organization chart in chart order, each leading to its memory. */
function Teams() {
  const { t } = useTranslation();
  const { chart, teams } = useMemoryTeams(useBotNames());
  if (chart.isPending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (chart.isError)
    return (
      <LoadError
        message={t("company.organization.loadError")}
        retry={t("common.retry")}
        onRetry={() => void chart.refetch()}
      />
    );
  if (teams.length === 0) return null;
  return (
    <ListGroup title={t("memory.company.teams")} footer={t("memory.company.teamsFooter")}>
      {teams.map(({ member, bot, name }) => (
        <LinkRow
          key={member.key}
          id={`team-${member.key.replace(":", "-")}`}
          to="/company/memory/team/$lead"
          params={{ lead: member.key }}
          icon={<MemberMark member={member} bot={bot} />}
          title={t("memory.company.team", { name })}
          subtitle={member.title ?? undefined}
        />
      ))}
    </ListGroup>
  );
}
