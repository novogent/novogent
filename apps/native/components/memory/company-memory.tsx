import { useMemoryTeams, useTeamOfMemory } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import {
  EmptyState,
  ListSkeleton,
  Loaded,
  LoadError,
  Notice,
} from "@novogent/ui-native/components/states";
import { Info } from "lucide-react-native";

import { MemberMark } from "@/components/company/organization";
import { useBotNames } from "@/components/company/rule-change";
import { back, go } from "@/lib/go";

import { LearnedFacts, MemoryOffState } from "./learned-facts";
import { LinkedMemories } from "./linked-memories";
import { useMemoryService } from "./use-memory-service";

/**
 * What every Bot knows about the company (ADR-026): read, add, fix, forget and undo; and under it
 * each team's memory, one page per team of the organization chart.
 */
export function CompanyMemoryScreen() {
  const { t } = useTranslation();
  const service = useMemoryService();
  return (
    <Page
      title={t("memory.company.title")}
      intro={t("memory.company.intro")}
      onBack={() => back("/company")}
    >
      <Loaded query={service} failed={t("memory.learned.loadFailed")}>
        {({ on }) =>
          on ? (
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
  if (chart.isPending) return <ListSkeleton rows={2} />;
  if (chart.isError)
    return (
      <LoadError
        message={t("company.organization.loadError")}
        onRetry={() => void chart.refetch()}
      />
    );
  if (teams.length === 0) return null;
  return (
    <ListGroup title={t("memory.company.teams")} footer={t("memory.company.teamsFooter")}>
      {teams.map(({ member, bot, name }) => (
        <Row
          key={member.key}
          testID={`team-${member.key.replace(":", "-")}`}
          leading={<MemberMark member={member} bot={bot} />}
          title={t("memory.company.team", { name })}
          subtitle={member.title ?? undefined}
          opens
          onPress={() => go(`/company/memory/team/${encodeURIComponent(member.key)}`)}
        />
      ))}
    </ListGroup>
  );
}

/**
 * What every Bot in one team knows (ADR-024's team, ADR-026's memory), by the lead's member key.
 * A member who no longer leads a team keeps what its team remembered here, read by no Bot.
 */
export function TeamMemoryScreen({ lead }: { lead: string }) {
  const { t } = useTranslation();
  const service = useMemoryService();
  const { known, name, leading } = useTeamOfMemory(lead, useBotNames());
  return (
    <Page
      title={name ? t("memory.team.title", { name }) : t("memory.team.plain")}
      intro={name ? t("memory.team.intro", { name }) : undefined}
      onBack={() => back("/company/memory")}
    >
      {!known ? (
        <EmptyState title={t("memory.team.missing")} />
      ) : (
        <Loaded query={service} failed={t("memory.learned.loadFailed")}>
          {({ on }) =>
            !on ? (
              <MemoryOffState />
            ) : name === null ? (
              <ListSkeleton />
            ) : (
              <>
                {leading ? null : (
                  <Notice icon={Info}>{t("memory.team.notLeading", { name })}</Notice>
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
