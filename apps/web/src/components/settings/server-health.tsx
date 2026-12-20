import type { SecurityAudit } from "@novogent/api/schemas/health";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { useFormat } from "@/components/settings/format";
import { LinkRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

/** How often the page reads the audit again while Hermes runs it. */
const AUDIT_POLL_MS = 2_000;

/**
 * Why the server misbehaves, for the owner: the logs, the problems in each Bot's settings, with a way
 * back for a Bot that runs in Codex instead of Hermes, and Hermes's security check of the packages it
 * runs on, with what it found.
 */
export function ServerHealth() {
  const { t } = useTranslation();
  return (
    <>
      <ListGroup title={t("settings.health.title")}>
        <LinkRow
          id="server-logs"
          to="/settings/logs"
          icon={
            <Tile>
              <ScrollText />
            </Tile>
          }
          title={t("settings.health.logs")}
          subtitle={t("settings.health.logsLine")}
        />
      </ListGroup>
      <ConfigIssues />
      <SecurityCheck />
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

function ConfigIssues() {
  const { t } = useTranslation();
  const issues = useQuery({
    ...orpc.settings.configIssues.queryOptions(),
    retry: 1,
    meta: { ownErrorState: true },
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const nameOf = (botId: string) => bots.data?.find((bot) => bot.id === botId)?.name ?? botId;
  const queryClient = useQueryClient();
  const leave = useMutation({
    mutationFn: (botId: string) => client.settings.leaveCodex({ botId }),
    onSuccess: (next, botId) => {
      queryClient.setQueryData(orpc.settings.configIssues.queryKey(), next);
      toast.success(t("settings.health.codexLeft", { name: nameOf(botId) }));
    },
    onError: () => void toast.error(t("settings.health.codexFailed")),
  });
  const found = issues.data?.issues ?? [];
  const inCodex = issues.data?.inCodex ?? [];
  const count = found.length + inCodex.length;
  return (
    <ListGroup
      title={t("settings.health.issues")}
      aside={count > 0 ? t("settings.health.issuesCount", { count }) : null}
    >
      {issues.isPending ? (
        <Row title={t("settings.server.checking")} />
      ) : issues.isError ? (
        <Row title={t("settings.health.issuesFailed")} wrap />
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
                  busy={leave.isPending && leave.variables === botId}
                  disabled={leave.isPending}
                  onClick={() => leave.mutate(botId)}
                >
                  {t("settings.health.codexLeave")}
                </Button>
              }
            />
          ))}
          {found.map((issue, index) => (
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

function SecurityCheck() {
  const { t } = useTranslation();
  const format = useFormat();
  const queryClient = useQueryClient();
  const audit = useQuery({
    ...orpc.settings.securityAudit.queryOptions(),
    retry: 1,
    refetchInterval: (query) => (query.state.data?.state === "running" ? AUDIT_POLL_MS : false),
    meta: { ownErrorState: true },
  });
  const run = useMutation({
    mutationFn: () => client.settings.runSecurityAudit(),
    onSuccess: (next) => queryClient.setQueryData(orpc.settings.securityAudit.queryKey(), next),
    onError: () => void toast.error(t("settings.health.auditStartFailed")),
  });
  const last: SecurityAudit | undefined = audit.data;
  const running = last?.state === "running" || run.isPending;
  const when = (at: number | null) =>
    at === null
      ? null
      : t("settings.health.auditAt", {
          day: format.day(new Date(at)),
          time: format.time(new Date(at)),
        });
  const summary = !last
    ? audit.isError
      ? t("settings.loadError")
      : t("settings.server.checking")
    : last.state === "never"
      ? t("settings.health.auditNever")
      : last.state === "running"
        ? t("settings.health.auditRunning")
        : last.state === "failed"
          ? t("settings.health.auditFailed")
          : last.findings.length === 0
            ? t("settings.health.auditClean", { count: last.components })
            : t("settings.health.auditFound", {
                count: last.findings.length,
                components: last.components,
              });
  return (
    <ListGroup title={t("settings.health.audit")} footer={t("settings.health.auditPrivacy")}>
      <Row
        id="security-audit"
        title={<span aria-live="polite">{summary}</span>}
        subtitle={last && last.state !== "never" && !running ? when(last.at) : null}
        wrap
        trailing={
          <Button
            variant="secondary"
            size="sm"
            data-audit="run"
            busy={running}
            disabled={!last}
            onClick={() => run.mutate()}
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
                  ? t("settings.health.fixedIn", { versions: finding.fixedIn.join(", ") })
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
