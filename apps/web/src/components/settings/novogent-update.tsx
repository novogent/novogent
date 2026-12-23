import type { NovogentUpdates } from "@novogent/api/schemas/updates";
import { dateFormat } from "@novogent/core";
import { pickLanguage, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageCheck } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

import { ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

/** While an update runs the server goes away and comes back, so the page keeps asking. */
const RUNNING_MS = 3_000;
const RESTING_MS = 60_000;

/** A day and an hour in the reader's zone ("Thu, Dec 24, 5:00 PM"). */
function useMoment() {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const format = dateFormat(i18n.language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    return (at: number) => format.format(new Date(at));
  }, [i18n.language]);
}

/** The owner's four presses; each answers the page's next state. */
function useUpdateActions() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const key = orpc.updates.state.queryKey();
  const kept = (next: NovogentUpdates) => queryClient.setQueryData(key, next);
  const failed = (message: string) => () => {
    toast.error(message);
    void queryClient.invalidateQueries({ queryKey: key });
  };
  const refused = failed(t("settings.updates.failedAction"));
  return {
    check: useMutation(
      orpc.updates.check.mutationOptions({
        onSuccess: kept,
        onError: failed(t("settings.updates.checkFailed")),
      }),
    ),
    postpone: useMutation(
      orpc.updates.postpone.mutationOptions({ onSuccess: kept, onError: refused }),
    ),
    install: useMutation(
      orpc.updates.install.mutationOptions({ onSuccess: kept, onError: refused }),
    ),
    setAutomatic: useMutation(
      orpc.updates.setAutomatic.mutationOptions({
        onSuccess: kept,
        onError: failed(t("settings.updates.automaticFailed")),
      }),
    ),
  };
}

type Waiting = NonNullable<NovogentUpdates["waiting"]>;

/** The release that waits: what it changes, when it installs and what the owner may do with it. */
function WaitingUpdate({
  waiting,
  way,
  actions,
}: {
  waiting: Waiting;
  way: NovogentUpdates["way"];
  actions: ReturnType<typeof useUpdateActions>;
}) {
  const { t, i18n } = useTranslation();
  const moment = useMoment();
  const { hold, from, latest } = waiting;
  const busy = actions.install.isPending || actions.postpone.isPending;
  const notes = pickLanguage([i18n.language]) === "tr" ? waiting.notes.tr : waiting.notes.en;
  const when =
    hold === "way"
      ? way === "here"
        ? null
        : t(`settings.updates.way.${way}`)
      : hold
        ? t(`settings.updates.hold.${hold}`, { hermes: waiting.minHermes })
        : from !== null && latest !== null
          ? t(`settings.updates.${waiting.postponed ? "postponed" : "when"}`, {
              from: moment(from),
              latest: moment(latest),
            })
          : null;
  return (
    <li
      id="novogent-update-waiting"
      data-hold={hold ?? "none"}
      className="space-y-3 px-4 py-3 not-first:separator-t"
    >
      <div>
        <p className="text-body font-medium">
          {t("settings.updates.waitingTitle", { version: waiting.version })}
        </p>
        <p className="text-footnote text-ink-2">
          {t(`settings.updates.urgency.${waiting.urgency}`)}
        </p>
      </div>
      {when ? <p className="text-subhead text-pretty">{when}</p> : null}
      <div>
        <p className="text-footnote font-medium text-ink-2">{t("settings.updates.notes")}</p>
        <p className="mt-0.5 text-subhead text-pretty break-words whitespace-pre-line">{notes}</p>
      </div>
      {waiting.canInstall ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              id="novogent-update-install"
              variant="primary"
              disabled={busy}
              onClick={() => actions.install.mutate({})}
            >
              {t("settings.updates.install")}
            </Button>
            {waiting.postponeTo !== null ? (
              <Button
                id="novogent-update-postpone"
                variant="quiet"
                disabled={busy}
                onClick={() => actions.postpone.mutate({})}
              >
                {t("settings.updates.postpone")}
              </Button>
            ) : null}
          </div>
          <p className="text-footnote text-pretty text-ink-2">
            {t("settings.updates.installHint")}
          </p>
        </>
      ) : null}
    </li>
  );
}

/**
 * Settings, Server: which Novogent runs, whether a newer one waits and when it installs. The owner
 * puts it off, installs it now or keeps security updates from installing themselves.
 */
export function NovogentUpdatePanel() {
  const { t } = useTranslation();
  const moment = useMoment();
  const queryClient = useQueryClient();
  const actions = useUpdateActions();
  const state = useQuery({
    ...orpc.updates.state.queryOptions(),
    meta: { ownErrorState: true },
    refetchInterval: (query) => (query.state.data?.running ? RUNNING_MS : RESTING_MS),
  });
  const found = state.data;
  const version = found?.version;
  const shown = useRef(version);
  useEffect(() => {
    // Everything else on the screen still comes from the version that just went away.
    if (shown.current && version && shown.current !== version) void queryClient.invalidateQueries();
    shown.current = version;
  }, [queryClient, version]);

  if (!found)
    return state.isPending && !state.isPaused ? (
      <ListSkeleton rows={2} />
    ) : (
      <LoadError message={t("settings.updates.loadFailed")} onRetry={() => void state.refetch()} />
    );

  const { waiting, running, last, way } = found;
  const checks = found.setUp && way !== "development" && way !== "workspace";
  const automatic = actions.setAutomatic.isPending
    ? actions.setAutomatic.variables.on
    : found.automatic;
  const status = !checks
    ? undefined
    : actions.check.isPending
      ? t("settings.updates.checking")
      : found.checkedAt === null
        ? t("settings.updates.neverChecked")
        : found.problem
          ? t(`settings.updates.problem.${found.problem}`)
          : t(`settings.updates.${waiting ? "checkedWaiting" : "checked"}`, {
              time: moment(found.checkedAt),
            });

  return (
    <section id="novogent-update" aria-busy={state.isFetching}>
      <ListGroup title={t("settings.updates.title")}>
        <Row
          icon={
            <Tile>
              <PackageCheck />
            </Tile>
          }
          title={
            <span className="tabular-nums">
              {t("settings.updates.waitingTitle", { version: found.version })}
            </span>
          }
          wrap
          folds
          subtitle={status}
          trailing={
            checks && !running ? (
              <Button
                id="novogent-update-check"
                size="sm"
                variant="quiet"
                disabled={actions.check.isPending}
                onClick={() => actions.check.mutate({})}
              >
                {t("settings.updates.check")}
              </Button>
            ) : null
          }
        />
        {!found.setUp ? (
          <li className="px-4 py-3 text-footnote text-pretty text-ink-2 not-first:separator-t">
            {t("settings.updates.notSetUp")}
          </li>
        ) : null}
        {running ? (
          <li className="px-4 py-3 not-first:separator-t">
            <p role="status" className="text-subhead text-pretty">
              {t(`settings.updates.running.${running.stage}`, { version: running.version })}
            </p>
          </li>
        ) : waiting ? (
          <WaitingUpdate waiting={waiting} way={way} actions={actions} />
        ) : found.setUp && way !== "here" ? (
          <li className="px-4 py-3 text-footnote text-pretty text-ink-2 not-first:separator-t">
            {t(`settings.updates.way.${way}`)}
          </li>
        ) : null}
        {!running && last ? (
          <li className="px-4 py-3 not-first:separator-t" data-last-update={last.problem ?? "done"}>
            <p className="text-footnote text-pretty text-ink-2">
              {last.problem
                ? t("settings.updates.lastFailed", {
                    version: last.version,
                    time: moment(last.at),
                    why: t(`settings.updates.why.${last.problem}`),
                  })
                : t("settings.updates.lastDone", { version: last.version, time: moment(last.at) })}
            </p>
          </li>
        ) : null}
        {found.quiet ? (
          <NoteRow title={t("settings.updates.tell.quietTitle")}>
            {t(`settings.updates.quiet.${found.quiet}`)}
          </NoteRow>
        ) : null}
        {found.setUp && way === "here" ? (
          <Row
            title={t("settings.updates.automatic")}
            subtitle={t("settings.updates.automaticHint")}
            wrap
            trailing={
              <Switch
                id="novogent-update-automatic"
                label={t("settings.updates.automatic")}
                checked={automatic}
                busy={actions.setAutomatic.isPending}
                onCheckedChange={(on) => actions.setAutomatic.mutate({ on })}
              />
            }
          />
        ) : null}
      </ListGroup>
    </section>
  );
}
