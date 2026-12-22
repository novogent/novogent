import { companyMain } from "@novogent/api/schemas/bot-id";
import type { Bot } from "@novogent/api/schemas/bots";
import type { SecurityAudit } from "@novogent/api/schemas/health";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { homeOf, useHomeChoice } from "@/components/roster/home-choice";
import { useFormat } from "@/components/settings/format";
import { LinkRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { homeSearch } from "@/components/settings/model-home";
import { useShell } from "@/components/shell/shell-context";
import { LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

/** How often the page reads the audit again while Hermes runs it. */
const AUDIT_POLL_MS = 2_000;

/** The primary's repair and Novogent log still work when its Hermes cannot supply a roster. */
export function useServerHome(home: string) {
  const { roster } = useShell();
  const choice = useHomeChoice(home);
  const primary = home === "primary";
  const options = new Map(choice.options);
  const main = options.get("primary");
  if (main?.disabled) options.set("primary", { value: main.value, label: main.label });
  const bots = roster.rows.map(({ bot }) => bot).filter((bot) => homeOf(bot) === home);
  return {
    primary,
    bots,
    defaultBot: primary ? companyMain(bots) : bots.find((bot) => bot.profileName === "default"),
    choice: {
      ...choice,
      options,
      selected: options.get(home),
      visible: !primary || options.size > 1,
    },
  };
}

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
  const options = orpc.settings.configIssues.queryOptions({ input: { home } });
  const issues = useQuery({
    ...options,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const names = new Map(bots.map((bot) => [bot.id, bot.name]));
  const queryClient = useQueryClient();
  const leave = useMutation({
    mutationFn: (botId: string) => client.settings.leaveCodex({ botId }),
    onSuccess: (next) => queryClient.setQueryData(options.queryKey, next),
  });
  const found = issues.data?.issues ?? [];
  const inCodex = issues.data?.inCodex ?? [];
  if (
    issues.isError ||
    issues.isPaused ||
    found.some(({ botId }) => !names.has(botId)) ||
    inCodex.some((botId) => !names.has(botId))
  ) {
    return (
      <LoadError
        message={t("settings.health.issuesFailed")}
        onRetry={() => void issues.refetch()}
      />
    );
  }
  const count = found.length + inCodex.length;
  return (
    <ListGroup
      title={t("settings.health.issues")}
      aside={count > 0 ? t("settings.health.issuesCount", { count }) : null}
    >
      {issues.isPending ? (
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
                <Graded tone="bad">{`${t("settings.health.error")} · ${names.get(botId)}`}</Graded>
              }
              subtitle={t("settings.health.codex")}
              wrap
              trailing={
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={t("settings.health.codexLeaveFor", { name: names.get(botId) })}
                  busy={leave.isPending && leave.variables === botId}
                  disabled={leave.isPending}
                  onClick={() =>
                    leave.mutate(botId, {
                      onSuccess: () =>
                        void toast.success(
                          t("settings.health.codexLeft", { name: names.get(botId) }),
                        ),
                      onError: () => void toast.error(t("settings.health.codexFailed")),
                    })
                  }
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
                  {`${t(`settings.health.${issue.severity}`)} · ${names.get(issue.botId)}`}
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
  const format = useFormat();
  const queryClient = useQueryClient();
  const options = orpc.settings.securityAudit.queryOptions({ input: { home } });
  const audit = useQuery({
    ...options,
    retry: 1,
    refetchInterval: (query) => (query.state.data?.state === "running" ? AUDIT_POLL_MS : false),
    meta: { ownErrorState: true },
  });
  const run = useMutation({
    mutationFn: () => client.settings.runSecurityAudit({ home }),
    onSuccess: (next) => queryClient.setQueryData(options.queryKey, next),
  });
  if (audit.isError || audit.isPaused) {
    return <LoadError message={t("settings.loadError")} onRetry={() => void audit.refetch()} />;
  }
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
    ? t("settings.server.checking")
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
            onClick={() =>
              run.mutate(undefined, {
                onError: () => void toast.error(t("settings.health.auditStartFailed")),
              })
            }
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
