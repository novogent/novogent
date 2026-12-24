import type { Bot } from "@novogent/api/schemas/bots";
import { useConfigIssues, useSecurityAudit, useServerHomeOf } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ScrollText } from "lucide-react";
import type { ReactNode } from "react";

import { useHomeChoice } from "@/components/roster/home-choice";
import { LinkRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { homeSearch } from "@/components/settings/model-home";
import { useShell } from "@/components/shell/shell-context";
import { LoadError } from "@/components/states";

/** The primary's repair and Novogent log still work when its Hermes cannot supply a roster. */
export const useServerHome = (home: string) =>
  useServerHomeOf(home, useShell().roster, useHomeChoice(home));

type HealthProps = { home: string; bots: readonly Bot[] };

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
        <LinkRow
          id="server-logs"
          to="/settings/logs"
          search={homeSearch(home)}
          icon={
            <Tile>
              <ScrollText />
            </Tile>
          }
          title={t("settings.health.logs")}
          subtitle={t(
            home === "primary" ? "settings.health.logsLine" : "settings.health.hermesLogs",
          )}
        />
      </ListGroup>
      <ConfigIssues home={home} bots={bots} />
      <SecurityCheck home={home} />
    </>
  );
}

/** A line led by a dot in its grade's colour; the words carry the grade, the dot only marks it. */
function Graded({ tone, children }: { tone: "bad" | "warn"; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden
        className={`inline-block size-2 shrink-0 rounded-full ${tone === "bad" ? "bg-danger" : "bg-warning"}`}
      />
      {children}
    </span>
  );
}

function ConfigIssues({ home, bots }: HealthProps) {
  const { t } = useTranslation();
  const { query, failed, issues, inCodex, count, nameOf, leave, leaving } = useConfigIssues(
    home,
    bots,
  );
  if (failed) {
    return (
      <LoadError message={t("settings.health.issuesFailed")} onRetry={() => void query.refetch()} />
    );
  }
  return (
    <ListGroup
      title={t("settings.health.issues")}
      aside={count > 0 ? t("settings.health.issuesCount", { count }) : null}
    >
      {query.isPending ? (
        <Row title={t("settings.server.checking")} />
      ) : count === 0 ? (
        <Row title={t("settings.health.issuesNone")} wrap />
      ) : (
        <>
          {inCodex.map((botId) => (
            <Row
              key={`codex:${botId}`}
              id={`in-codex-${botId}`}
              title={
                <Graded tone="bad">{`${t("settings.health.error")} · ${nameOf(botId)}`}</Graded>
              }
              subtitle={t("settings.health.codex")}
              wrap
              trailing={
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t("settings.health.codexLeaveFor", { name: nameOf(botId) })}
                  busy={leaving === botId}
                  disabled={leaving !== null}
                  onClick={() => leave(botId)}
                >
                  {t("settings.health.codexLeave")}
                </Button>
              }
            />
          ))}
          {issues.map((issue, index) => (
            <NoteRow
              key={`${issue.botId}:${index}`}
              title={
                <Graded tone={issue.severity === "error" ? "bad" : "warn"}>
                  {`${t(`settings.health.${issue.severity}`)} · ${nameOf(issue.botId)}`}
                </Graded>
              }
            >
              <p className="text-ink">{issue.message}</p>
              {issue.hint ? <p>{issue.hint}</p> : null}
            </NoteRow>
          ))}
        </>
      )}
    </ListGroup>
  );
}

function SecurityCheck({ home }: { home: string }) {
  const { t, i18n } = useTranslation();
  const { query, last, running, run, summary, when } = useSecurityAudit(home);
  if (query.isError || query.isPaused) {
    return <LoadError message={t("settings.loadError")} onRetry={() => void query.refetch()} />;
  }
  return (
    <ListGroup title={t("settings.health.audit")} footer={t("settings.health.auditPrivacy")}>
      <Row
        id="security-audit"
        title={<span aria-live="polite">{summary}</span>}
        subtitle={when}
        wrap
        trailing={
          <Button
            variant="secondary"
            size="sm"
            data-audit="run"
            busy={running}
            disabled={!last}
            onClick={run}
          >
            {t("settings.health.auditRun")}
          </Button>
        }
      />
      {last?.state === "failed" && last.output.length > 0 ? (
        <li className="px-4 py-3 not-first:separator-t">
          <pre className="font-mono text-caption whitespace-pre-wrap break-words text-ink-2">
            {last.output.join("\n")}
          </pre>
        </li>
      ) : null}
      {last?.state === "done"
        ? last.findings.map((finding) => (
            <NoteRow
              key={`${finding.source}:${finding.package}:${finding.id}`}
              title={
                <Graded
                  tone={
                    finding.severity === "critical" || finding.severity === "high" ? "bad" : "warn"
                  }
                >
                  {`${t(`settings.health.severity.${finding.severity}`)} · ${finding.package} ${finding.version}`}
                </Graded>
              }
            >
              {finding.summary ? <p className="text-ink">{finding.summary}</p> : null}
              <p>
                {finding.fixedIn.length > 0
                  ? t("settings.health.fixedIn", {
                      versions: joinList(finding.fixedIn, i18n.language),
                    })
                  : t("settings.health.noFix")}
              </p>
              <p className="font-mono text-caption break-all select-text">
                {finding.id} · {finding.source}
              </p>
            </NoteRow>
          ))
        : null}
    </ListGroup>
  );
}
