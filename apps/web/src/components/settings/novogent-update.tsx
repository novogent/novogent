import type { NovogentUpdates } from "@novogent/api/schemas/updates";
import {
  type UpdateActions,
  useNovogentUpdate,
  useWaitingWords,
  type WaitingUpdate as Waiting,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { Link } from "@tanstack/react-router";
import { PackageCheck } from "lucide-react";

import { ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";

/** To the backups: a container's owner makes one before giving it a new image. */
function BackUpFirst() {
  const { t } = useTranslation();
  return (
    <Link
      to="/settings/backups"
      className="flex min-h-11 w-fit items-center text-subhead font-medium text-ink underline"
    >
      {t("settings.updates.backUpFirst")}
    </Link>
  );
}

/** The release that waits: what it changes, when it installs and what the owner may do with it. */
function WaitingUpdate({
  waiting,
  way,
  actions,
}: {
  waiting: Waiting;
  way: NovogentUpdates["way"];
  actions: UpdateActions;
}) {
  const { t } = useTranslation();
  const { title, urgency, notes, when } = useWaitingWords(waiting, way);
  const busy = actions.install.isPending || actions.postpone.isPending;
  return (
    <li
      id="novogent-update-waiting"
      data-hold={waiting.hold ?? "none"}
      className="space-y-3 px-4 py-3 not-first:separator-t"
    >
      <div>
        <p className="text-body font-medium">{title}</p>
        <p className="text-footnote text-ink-2">{urgency}</p>
      </div>
      {when ? <p className="text-subhead text-pretty">{when}</p> : null}
      {way === "container" ? <BackUpFirst /> : null}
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
  const { state, actions, checks, automatic, status, last } = useNovogentUpdate();
  const found = state.data;
  if (!found)
    return state.isPending ? (
      <ListSkeleton rows={2} />
    ) : (
      <LoadError message={t("settings.updates.loadFailed")} onRetry={() => void state.refetch()} />
    );

  const { waiting, running, way } = found;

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
            {way === "container" ? <BackUpFirst /> : null}
          </li>
        ) : null}
        {last ? (
          <li
            className="px-4 py-3 not-first:separator-t"
            data-last-update={found.last?.problem ?? "done"}
          >
            <p className="text-footnote text-pretty text-ink-2">{last}</p>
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
