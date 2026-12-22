import type { MaintenanceRisk } from "@novogent/api/schemas/settings";
import type { HermesRepairEvent } from "@novogent/api/schemas/settings";
import { joinList, pickLanguage, useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

type Shown = Exclude<HermesRepairEvent, { type: "done" | "failed" }>;
type Ending = "restarting" | "notDone" | "failed" | "notInstalled";

/** How many of a repair's lines the card keeps; Hermes's installer prints many. */
const KEPT = 200;
/** How long the card waits for the restarted server to reach Hermes before it says it does not. */
const RESTART_WAIT_MS = 90_000;
const RESTART_POLL_MS = 2_500;

const TONE: Record<Extract<Shown, { type: "line" }>["tone"], string> = {
  step: "text-ink",
  info: "text-ink-2",
  ok: "text-ink",
  warn: "text-warning",
  fail: "text-danger",
  output: "font-mono text-caption text-ink-3",
};

/**
 * Whether the server reaches its Hermes, asked only for the company's owner, who can repair it;
 * `data` stays undefined for everyone else.
 */
export function useHermesReach(enabled = true) {
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  return useQuery({
    ...orpc.settings.hermesReach.queryOptions(),
    enabled: owner && enabled,
    retry: false,
    meta: { ownErrorState: true },
  });
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });

/** Waits for the restarted server to reach Hermes; its first answers may come from the old one. */
export async function reachAfterRestart(signal: AbortSignal): Promise<boolean> {
  const deadline = Date.now() + RESTART_WAIT_MS;
  while (Date.now() < deadline && !signal.aborted) {
    await pause(RESTART_POLL_MS, signal);
    const now = await client.settings.hermesReach(undefined, { signal }).catch(() => null);
    if (now?.reachable) return true;
  }
  return false;
}

/**
 * Runs the server's repair of its connection to Hermes and follows it until it ends, through the
 * server's restart when it needs one; a repair that reaches Hermes refreshes every query.
 */
export function useRepair() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<Shown[]>([]);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(async () => {
    if (controller.current) return;
    const own = new AbortController();
    controller.current = own;
    setLines([]);
    setEnding(null);
    setRunning(true);
    const language = pickLanguage([i18n.language]);
    let end: Ending | "done" = "failed";
    try {
      const stream = await client.settings.repairHermes({ language }, { signal: own.signal });
      for await (const event of stream) {
        if (event.type === "line" || event.type === "note") {
          setLines((kept) => [...kept, event].slice(-KEPT));
          continue;
        }
        if (event.type === "failed") end = event.problem;
        else if (event.restarts) end = "restarting";
        else end = event.reachable ? "done" : "notDone";
        break;
      }
      if (end === "restarting") {
        setEnding("restarting");
        end = (await reachAfterRestart(own.signal)) ? "done" : "notDone";
      }
    } catch {
      // The stream broke: the page left or the server went away; the repair goes on there.
    }
    controller.current = null;
    setRunning(false);
    if (own.signal.aborted) return;
    if (end === "done") {
      setEnding(null);
      toast.success(t("settings.repair.done"));
      void queryClient.invalidateQueries();
    } else setEnding(end);
  }, [i18n, queryClient, t]);

  return { lines, ending, running, start };
}

/** A repair's steps as they run, then how it ended. */
export function RepairProgress({ repair }: { repair: ReturnType<typeof useRepair> }) {
  const { t } = useTranslation();
  const { ending } = repair;
  return (
    <>
      {repair.lines.length > 0 ? (
        <ol
          aria-live="polite"
          className="max-h-72 space-y-1 overflow-y-auto rounded-lg bg-fill-1 px-3 py-2.5 text-footnote"
        >
          {repair.lines.map((line, index) =>
            line.type === "note" ? (
              <li key={index} className="space-y-0.5 py-1">
                {line.title ? <p className="font-medium text-ink">{line.title}</p> : null}
                <pre className="font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
                  {line.body}
                </pre>
              </li>
            ) : (
              <li key={index} data-tone={line.tone} className={cn("break-words", TONE[line.tone])}>
                {line.text}
              </li>
            ),
          )}
        </ol>
      ) : null}
      {ending ? (
        <p
          data-ending={ending}
          className={cn(
            "text-subhead text-pretty",
            ending === "restarting" ? "text-ink" : "text-danger",
          )}
        >
          {t(`settings.repair.${ending}`)}
        </p>
      ) : null}
    </>
  );
}

/**
 * What a page that needs Hermes shows when the server can't reach it: the failure and Try again,
 * and for the company's owner on an installation the repair of the connection, with Hermes's own
 * words on the cause and the repair's steps as they run.
 */
export function MaintenanceWarning({ risk }: { risk: MaintenanceRisk }) {
  const { t, i18n } = useTranslation();
  const names = joinList(
    risk.map(({ machine, bots }) => {
      const name = machine ?? t("settings.unknownMachine");
      return bots.length ? `${name} (${joinList(bots, i18n.language)})` : name;
    }),
    i18n.language,
  );
  return (
    <p className="text-footnote text-pretty text-ink-2">
      {t("settings.maintenanceRisk", { names })}
    </p>
  );
}

export function HermesOffline({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const repair = useRepair();
  const found = useHermesReach(!repair.running).data;
  const repairable = found?.repairable === true && !found.reachable && !found.risk?.length;
  const busy = repair.running || found?.repairing === true;

  return (
    <div id="hermes-offline" role="alert" className="card space-y-4 px-5 py-6">
      <p className="text-subhead text-pretty text-ink-2">{t("settings.hermesOffline")}</p>
      {repairable ? (
        <p className="text-footnote text-pretty text-ink-2">{t("settings.repair.intro")}</p>
      ) : null}
      {repairable && found.reason ? (
        <details className="rounded-lg bg-fill-1 px-3 text-footnote">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
            {t("settings.repair.reason")}
          </summary>
          <pre className="pb-3 font-mono text-caption break-words whitespace-pre-wrap text-ink-2">
            {found.reason}
          </pre>
        </details>
      ) : null}
      {found?.risk?.length ? <MaintenanceWarning risk={found.risk} /> : null}
      <RepairProgress repair={repair} />
      <div className="flex flex-wrap gap-2">
        {repairable || busy ? (
          <Button
            id="hermes-repair"
            variant="primary"
            disabled={busy}
            onClick={() => void repair.start()}
          >
            {busy ? t("settings.repair.running") : t("settings.repair.start")}
          </Button>
        ) : null}
        <Button onClick={onRetry}>{t("common.retry")}</Button>
      </div>
    </div>
  );
}

/**
 * The way from a screen that can't reach Hermes to its repair on Settings, Server: only for the
 * company's owner, and only when the server answers and says it can repair the connection.
 */
export function HermesRepairLink({
  size = "md",
  className,
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const { t } = useTranslation();
  const reach = useHermesReach();
  if (reach.data?.reachable !== false || !reach.data.repairable) return null;
  return (
    <Link
      to="/settings/server"
      data-hermes-repair-link
      className={cn(buttonVariants({ variant: "accent", size }), className)}
    >
      {t("settings.repair.start")}
    </Link>
  );
}
