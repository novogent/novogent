import { MaintenanceWarning } from "./hermes-offline";
import type { HermesUpdateInfo } from "@novogent/api/schemas/settings";
import {
  type HermesEnding,
  type HermesProgress,
  useAheadWords,
  useHermesEndingWords,
  useHermesProgressWords,
  useHermesUpdatePanel,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { RefreshCw } from "lucide-react";

import { RepairProgress, useRepair } from "@/components/settings/hermes-offline";
import { ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";

/** Hermes's own words, folded away: they are technical and English. */
function HermesSays({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <details className="mt-1.5 rounded-lg bg-fill-1 px-3 text-footnote">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
        {t("settings.hermesUpdate.hermesSays")}
      </summary>
      <pre className="pb-3 font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
        {text}
      </pre>
    </details>
  );
}

/** Where a running update stands, with the choices it offers while it waits for the Bots' work. */
function UpdateProgress({
  progress,
  onChoose,
}: {
  progress: HermesProgress;
  onChoose: (choice: "stopWork" | "cancel") => void;
}) {
  const { t } = useTranslation();
  const { line, left } = useHermesProgressWords(progress);

  return (
    <div className="space-y-3">
      <p role="status" className="text-subhead text-pretty text-ink">
        {line}
      </p>
      {left ? <p className="text-footnote text-pretty text-ink-2">{left}</p> : null}
      {progress.canStopWork || progress.canCancel ? (
        <div className="flex flex-wrap gap-2">
          {progress.canStopWork ? (
            <Button id="hermes-update-stop-work" onClick={() => onChoose("stopWork")}>
              {t("settings.hermesUpdate.stopWork")}
            </Button>
          ) : null}
          {progress.canCancel ? (
            <Button id="hermes-update-cancel" variant="quiet" onClick={() => onChoose("cancel")}>
              {t("settings.hermesUpdate.cancel")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {progress.lines.length > 0 ? (
        <details className="rounded-lg bg-fill-1 px-3 text-footnote">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
            {t("settings.hermesUpdate.steps")}
          </summary>
          <ol className="max-h-72 space-y-0.5 overflow-y-auto pb-3 font-mono text-caption text-ink-2 select-text">
            {progress.lines.map((line, index) => (
              <li key={index} className="break-words whitespace-pre-wrap">
                {line}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}

/** How an update ended; a failure offers the repair of the connection in place. */
function UpdateEnding({ ending }: { ending: HermesEnding }) {
  const { t } = useTranslation();
  const repair = useRepair();
  const { fault, line, says } = useHermesEndingWords(ending);

  return (
    <div className="space-y-3" data-update-ending={ending.kind}>
      <p
        role={fault ? "alert" : "status"}
        className={cn("text-subhead text-pretty", fault ? "text-danger" : "text-ink")}
      >
        {line}
      </p>
      {ending.kind === "done" && says ? (
        <div className="text-footnote text-pretty text-ink-2">
          <p>{t("settings.hermesUpdate.note")}</p>
          <HermesSays text={says} />
        </div>
      ) : null}
      {ending.kind === "failed" && says ? <HermesSays text={says} /> : null}
      {fault ? (
        <>
          <RepairProgress repair={repair} />
          <Button
            id="hermes-update-repair"
            variant="primary"
            disabled={repair.running}
            onClick={() => void repair.start()}
          >
            {repair.running ? t("settings.repair.running") : t("settings.repair.start")}
          </Button>
        </>
      ) : null}
    </div>
  );
}

/** An installed Hermes newer than this Novogent was tested with, and the parts it affects. */
function AheadOfTested({
  version,
  found,
}: {
  version: string;
  found: NonNullable<HermesUpdateInfo["untested"]>;
}) {
  const { t } = useTranslation();
  const words = useAheadWords(found);
  return (
    <NoteRow title={t("settings.hermesUpdate.ahead", { version })}>
      <p
        data-hermes-ahead={found.affected.length ? "affected" : found.checked ? "fine" : "unknown"}
      >
        {words}
      </p>
    </NoteRow>
  );
}

/**
 * Settings, Server: whether a newer Hermes exists and, for the company's owner, its update from
 * here, which waits for the Bots' work or stops it on request, then restarts Novogent on it. A
 * version this Novogent was not tested with says so and is no ordinary update.
 */
export function HermesUpdatePanel() {
  const { t } = useTranslation();
  const update = useHermesUpdatePanel();
  const { found, offer, untested } = update;

  return (
    <ListGroup>
      <Row
        icon={
          <Tile>
            <RefreshCw />
          </Tile>
        }
        title={t("settings.server.update")}
        wrap
        subtitle={update.line}
        trailing={
          offer ? (
            <Button
              id="hermes-update-start"
              size="sm"
              variant={untested ? "quiet" : "primary"}
              onClick={update.start}
            >
              {t(`settings.hermesUpdate.${untested ? "startUntested" : "start"}`)}
            </Button>
          ) : null
        }
      />
      {untested && offer ? (
        <li id="hermes-update-untested" className="px-4 py-3 not-first:separator-t">
          <p className="text-footnote text-pretty text-ink-2">
            {t("settings.hermesUpdate.untestedHint")}
          </p>
        </li>
      ) : null}
      {found?.untested && found.current ? (
        <AheadOfTested version={found.current} found={found.untested} />
      ) : null}
      {found?.risk?.length ? (
        <li className="px-4 py-3 not-first:separator-t">
          <MaintenanceWarning risk={found.risk} />
        </li>
      ) : null}
      {found?.available && found.way === "elsewhere" ? (
        <NoteRow title={t("settings.hermesUpdate.elsewhere")}>
          {found.hermesSays ? <HermesSays text={found.hermesSays} /> : null}
        </NoteRow>
      ) : null}
      {found?.available && found.way === "notInstalled" ? (
        <NoteRow title={t("settings.hermesUpdate.notInstalled")}>{null}</NoteRow>
      ) : null}
      {update.progress || update.ending ? (
        <li id="hermes-update" className="px-4 py-3 not-first:separator-t">
          {update.progress ? (
            <UpdateProgress progress={update.progress} onChoose={update.choose} />
          ) : update.ending ? (
            <UpdateEnding ending={update.ending} />
          ) : null}
        </li>
      ) : null}
    </ListGroup>
  );
}
