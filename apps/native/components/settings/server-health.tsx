import type { Bot } from "@novogent/api/schemas/bots";
import {
  type ServerHome,
  useConfigIssues,
  useSecurityAudit,
  useServerHomeOf,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ScrollText } from "lucide-react-native";
import { View } from "react-native";

import { useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { go, type Path } from "@/lib/go";

import { homeSearch } from "./model-home";
import { Block, NoteRow, ToolText } from "./server-parts";

/** The primary's repair and Novogent log still work when its Hermes cannot supply a roster. */
export const useServerHome = (home: string): ServerHome =>
  useServerHomeOf(home, useShell().roster, useHomeChoice(home));

type HealthProps = { home: string; bots: readonly Bot[] };

const logsPath = (home: string): Path => {
  const search = new URLSearchParams(homeSearch(home)).toString();
  return search ? `/settings/logs?${search}` : "/settings/logs";
};

/**
 * Why the server misbehaves, for the owner: the logs, the problems in each Bot's settings, with a way
 * back for a Bot that runs in Codex instead of Hermes, and Hermes's security check of the packages it
 * runs on, with what it found.
 */
export function ServerHealth({ home, bots }: HealthProps) {
  const { t } = useTranslation();
  return (
    <>
      <ListGroup title={t("settings.health.title")}>
        <Row
          testID="server-logs"
          leading={<Tile icon={ScrollText} />}
          title={t("settings.health.logs")}
          subtitle={t(
            home === "primary" ? "settings.health.logsLine" : "settings.health.hermesLogs",
          )}
          opens
          onPress={() => go(logsPath(home))}
        />
      </ListGroup>
      <ConfigIssues home={home} bots={bots} />
      <SecurityCheck home={home} />
    </>
  );
}

function ConfigIssues({ home, bots }: HealthProps) {
  const { t } = useTranslation();
  const { query, failed, issues, inCodex, count, nameOf, leave, leaving } = useConfigIssues(
    home,
    bots,
  );
  if (failed)
    return (
      <LoadError message={t("settings.health.issuesFailed")} onRetry={() => void query.refetch()} />
    );
  return (
    <ListGroup
      title={t("settings.health.issues")}
      aside={count > 0 ? t("settings.health.issuesCount", { count }) : undefined}
    >
      {query.isPending ? (
        <Row title={t("settings.server.checking")} />
      ) : count === 0 ? (
        <Row title={t("settings.health.issuesNone")} />
      ) : (
        [
          ...inCodex.map((botId) => (
            <NoteRow
              key={`codex:${botId}`}
              testID={`in-codex-${botId}`}
              tone="danger"
              title={`${t("settings.health.error")} · ${nameOf(botId)}`}
            >
              <Text size="footnote" tone="ink-2">
                {t("settings.health.codex")}
              </Text>
              <View className="items-start pt-1">
                <Button
                  size="sm"
                  accessibilityLabel={t("settings.health.codexLeaveFor", { name: nameOf(botId) })}
                  busy={leaving === botId}
                  disabled={leaving !== null}
                  onPress={() => leave(botId)}
                >
                  {t("settings.health.codexLeave")}
                </Button>
              </View>
            </NoteRow>
          )),
          ...issues.map((issue, index) => (
            <NoteRow
              key={`${issue.botId}:${index}`}
              tone={issue.severity === "error" ? "danger" : "warning"}
              title={`${t(`settings.health.${issue.severity}`)} · ${nameOf(issue.botId)}`}
            >
              <Text size="footnote">{issue.message}</Text>
              {issue.hint ? (
                <Text size="footnote" tone="ink-2">
                  {issue.hint}
                </Text>
              ) : null}
            </NoteRow>
          )),
        ]
      )}
    </ListGroup>
  );
}

function SecurityCheck({ home }: { home: string }) {
  const { t, i18n } = useTranslation();
  const { query, last, running, run, summary, when } = useSecurityAudit(home);
  if (query.isError || query.isPaused)
    return <LoadError message={t("settings.loadError")} onRetry={() => void query.refetch()} />;
  return (
    <ListGroup title={t("settings.health.audit")} footer={t("settings.health.auditPrivacy")}>
      <Row
        testID="security-audit"
        title={summary}
        subtitle={when ?? undefined}
        trailing={
          <Button testID="run-audit" size="sm" busy={running} disabled={!last} onPress={run}>
            {t("settings.health.auditRun")}
          </Button>
        }
      />
      {last?.state === "failed" && last.output.length > 0 ? (
        <Block>
          <ToolText>{last.output.join("\n")}</ToolText>
        </Block>
      ) : null}
      {last?.state === "done"
        ? last.findings.map((finding) => (
            <NoteRow
              key={`${finding.source}:${finding.package}:${finding.id}`}
              tone={
                finding.severity === "critical" || finding.severity === "high"
                  ? "danger"
                  : "warning"
              }
              title={`${t(`settings.health.severity.${finding.severity}`)} · ${finding.package} ${finding.version}`}
            >
              {finding.summary ? <Text size="footnote">{finding.summary}</Text> : null}
              <Text size="footnote" tone="ink-2">
                {finding.fixedIn.length > 0
                  ? t("settings.health.fixedIn", {
                      versions: joinList(finding.fixedIn, i18n.language),
                    })
                  : t("settings.health.noFix")}
              </Text>
              <ToolText>{`${finding.id} · ${finding.source}`}</ToolText>
            </NoteRow>
          ))
        : null}
    </ListGroup>
  );
}
