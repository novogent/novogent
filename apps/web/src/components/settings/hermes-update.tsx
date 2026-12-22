import { MaintenanceWarning } from "./hermes-offline";
import type { HermesUpdateEvent } from "@novogent/api/schemas/settings";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { reachAfterRestart, RepairProgress, useRepair } from "@/components/settings/hermes-offline";
import { ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

type Progress = Extract<HermesUpdateEvent, { type: "progress" }>;
type Ending =
  | { kind: "restarting"; version: string | null }
  | { kind: "done"; version: string | null; note: string | null }
  | { kind: "notReached" }
  | { kind: "failed"; problem: "refused" | "failed" | "lost"; message: string | null }
  | { kind: "cancelled" }
  | { kind: "notInstalled" };

/** How long the page waits before it follows an update again after losing the server's stream. */
const RECONNECT_MS = 1_500;

/**
 * Starts Hermes's update, or follows the one running, until it ends: through Novogent's restart on
 * the new Hermes when it needs one, after which every query refreshes.
 */
function useHermesUpdate() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const follow = useCallback(
    async (start: boolean, untested = false) => {
      if (controller.current) return;
      const own = new AbortController();
      controller.current = own;
      setEnding(null);
      const language = (i18n.resolvedLanguage ?? i18n.language).startsWith("tr") ? "tr" : "en";
      let end: Extract<HermesUpdateEvent, { type: "done" | "failed" | "cancelled" }> | null = null;
      for (let first = true; ; first = false) {
        try {
          const stream = await client.settings.updateHermes(
            { language, start: start && first, untested },
            { signal: own.signal },
          );
          for await (const event of stream) {
            if (event.type === "progress") {
              setProgress(event);
              continue;
            }
            end = event;
            break;
          }
        } catch {
          // The stream broke: the page left or lost the server; the update goes on there.
        }
        if (end || own.signal.aborted) break;
        const now = await client.settings
          .hermesUpdate(undefined, { signal: own.signal })
          .catch(() => null);
        if (now) queryClient.setQueryData(orpc.settings.hermesUpdate.queryKey(), now);
        if (!now?.updating) break;
        await new Promise((resolve) => setTimeout(resolve, RECONNECT_MS));
      }
      if (end?.type === "done" && end.restarts) {
        setProgress(null);
        setEnding({ kind: "restarting", version: end.version });
        if (!(await reachAfterRestart(own.signal)) && !own.signal.aborted) {
          setEnding({ kind: "notReached" });
          end = null;
        }
      }
      controller.current = null;
      if (own.signal.aborted) return;
      setProgress(null);
      if (!end) return;
      if (end.type === "done") {
        setEnding({ kind: "done", version: end.version, note: end.note });
        void queryClient.invalidateQueries();
      } else if (end.type === "cancelled") setEnding({ kind: "cancelled" });
      else if (end.problem === "notInstalled") setEnding({ kind: "notInstalled" });
      // A release newer than the page knew: the fresh check shows it with what taking it means.
      else if (end.problem === "untested")
        void queryClient.invalidateQueries({ queryKey: orpc.settings.hermesUpdate.key() });
      else setEnding({ kind: "failed", problem: end.problem, message: end.message });
    },
    [i18n, queryClient],
  );

  const choose = useCallback(
    async (choice: "stopWork" | "cancel") => {
      const done =
        choice === "stopWork"
          ? await client.settings.stopWorkForHermesUpdate().catch(() => null)
          : await client.settings.cancelHermesUpdate().catch(() => null);
      if (!done?.ok) toast.error(t("settings.hermesUpdate.passed"));
    },
    [t],
  );

  return { progress, ending, follow, choose, running: progress !== null };
}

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
  progress: Progress;
  onChoose: (choice: "stopWork" | "cancel") => void;
}) {
  const { t, i18n } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const names = useMemo(() => {
    const named = progress.working.map(
      (profile) => bots.data?.find((bot) => bot.id === profile)?.name ?? profile,
    );
    return named.length
      ? new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" }).format(named)
      : null;
  }, [bots.data, i18n.language, progress.working]);
  const { phase } = progress;

  return (
    <div className="space-y-3">
      <p role="status" className="text-subhead text-pretty text-ink">
        {phase === "waiting"
          ? names
            ? t("settings.hermesUpdate.waiting", { names })
            : t("settings.hermesUpdate.waitingAnyone")
          : t(`settings.hermesUpdate.${phase}`)}
      </p>
      {phase === "waiting" && progress.waitLeftS !== null ? (
        <p className="text-footnote text-pretty text-ink-2">
          {t("settings.hermesUpdate.waitLeft", {
            count: Math.max(1, Math.ceil(progress.waitLeftS / 60)),
          })}
        </p>
      ) : null}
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
function UpdateEnding({ ending }: { ending: Ending }) {
  const { t } = useTranslation();
  const repair = useRepair();
  const fault = ending.kind === "failed" || ending.kind === "notReached";

  return (
    <div className="space-y-3" data-update-ending={ending.kind}>
      <p
        role={fault ? "alert" : "status"}
        className={cn("text-subhead text-pretty", fault ? "text-danger" : "text-ink")}
      >
        {ending.kind === "restarting" || ending.kind === "done"
          ? ending.version
            ? t(`settings.hermesUpdate.${ending.kind}Version`, { version: ending.version })
            : t(`settings.hermesUpdate.${ending.kind}`)
          : ending.kind === "failed"
            ? t(`settings.hermesUpdate.${ending.problem}`)
            : t(`settings.hermesUpdate.${ending.kind}`)}
      </p>
      {ending.kind === "done" && ending.note ? (
        <div className="text-footnote text-pretty text-ink-2">
          <p>{t("settings.hermesUpdate.note")}</p>
          <HermesSays text={ending.note} />
        </div>
      ) : null}
      {ending.kind === "failed" && ending.message ? <HermesSays text={ending.message} /> : null}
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

type Info = Awaited<ReturnType<typeof client.settings.hermesUpdate>>;

/** An installed Hermes newer than this Novogent was tested with, and the parts it affects. */
function AheadOfTested({
  version,
  found,
}: {
  version: string;
  found: NonNullable<Info["untested"]>;
}) {
  const { t, i18n } = useTranslation();
  const parts = new Intl.ListFormat(i18n.language, { style: "long", type: "conjunction" }).format(
    found.affected.map(({ part }) => t(`settings.hermesUpdate.part.${part}`)),
  );
  return (
    <NoteRow title={t("settings.hermesUpdate.ahead", { version })}>
      <p
        data-hermes-ahead={found.affected.length ? "affected" : found.checked ? "fine" : "unknown"}
      >
        {found.affected.length
          ? t("settings.hermesUpdate.aheadAffected", { parts })
          : t(`settings.hermesUpdate.${found.checked ? "aheadFine" : "aheadUnknown"}`)}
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
  const info = useQuery({
    ...orpc.settings.hermesUpdate.queryOptions(),
    retry: false,
    staleTime: 10 * 60_000,
    meta: { ownErrorState: true },
  });
  const update = useHermesUpdate();
  const { follow } = update;
  const updating = info.data?.updating === true;
  useEffect(() => {
    if (updating) void follow(false);
  }, [follow, updating]);

  const found = info.data;
  const busy = update.running || update.ending?.kind === "restarting";
  const untested = found?.available === true && !found.tested;
  const offer = found?.available === true && found.way === "here" && !busy && !found.risk?.length;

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
        subtitle={
          info.isPending
            ? t("settings.server.checking")
            : info.isError
              ? t("settings.server.updateUnknown")
              : untested
                ? info.data.target
                  ? t("settings.hermesUpdate.untested", { version: info.data.target })
                  : t("settings.hermesUpdate.untestedAny")
                : info.data.available
                  ? info.data.behind
                    ? t("settings.server.behind", { count: info.data.behind })
                    : t("settings.server.updateAvailable")
                  : t("settings.server.upToDate")
        }
        trailing={
          offer ? (
            <Button
              id="hermes-update-start"
              size="sm"
              variant={untested ? "quiet" : "primary"}
              onClick={() => void follow(true, untested)}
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
            <UpdateProgress progress={update.progress} onChoose={(c) => void update.choose(c)} />
          ) : update.ending ? (
            <UpdateEnding ending={update.ending} />
          ) : null}
        </li>
      ) : null}
    </ListGroup>
  );
}
