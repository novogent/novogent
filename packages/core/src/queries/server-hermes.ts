import type { AppRouterClient } from "@novogent/api/routers/index";
import type {
  HermesRepairEvent,
  HermesUpdateEvent,
  HermesUpdateInfo,
  MaintenanceRisk,
} from "@novogent/api/schemas/settings";
import { joinList, pickLanguage, useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { useApi } from "./api.ts";
import { useAccessStatus } from "./settings.ts";

// The server's connection to its Hermes: whether it answers, its repair and Hermes's own update.

const quietly = { meta: { ownErrorState: true } } as const;

export type RepairLine = Exclude<HermesRepairEvent, { type: "done" | "failed" }>;
type RepairEnding = "restarting" | "notDone" | "failed" | "notInstalled";

/** How many of a repair's lines the card keeps; Hermes's installer prints many. */
const KEPT = 200;
const RESTART_POLL_MS = 2_500;
/**
 * How often a restarted server is asked before it counts as gone, 90 seconds of asking. Tries are
 * counted, not time: a phone put away sleeps through the time and has to ask once it is back.
 */
const RESTART_TRIES = 36;

/**
 * Whether the server reaches its Hermes, asked only for the company's owner, who can repair it;
 * `data` stays undefined for everyone else.
 */
export function useHermesReach(enabled = true) {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  return useQuery({
    ...orpc.settings.hermesReach.queryOptions(),
    enabled: owner && enabled,
    retry: false,
    ...quietly,
  });
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });

/** Waits for the restarted server to reach Hermes; its first answers may come from the old one. */
export async function reachAfterRestart(
  client: AppRouterClient,
  signal: AbortSignal,
): Promise<boolean> {
  for (let left = RESTART_TRIES; left > 0 && !signal.aborted; left -= 1) {
    await pause(RESTART_POLL_MS, signal);
    const now = await client.settings.hermesReach(undefined, { signal }).catch(() => null);
    if (now?.reachable) return true;
    // A repair still at work is no silence.
    if (now?.repairing) left = RESTART_TRIES;
  }
  return false;
}

/**
 * Runs the server's repair of its connection to Hermes and follows it until it ends, through the
 * server's restart when it needs one and through a lost connection; a repair that reaches Hermes
 * refreshes every query.
 */
export function useRepair() {
  const { t, i18n } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<RepairLine[]>([]);
  const [ending, setEnding] = useState<RepairEnding | null>(null);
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
    let end: RepairEnding | "done" | null = null;
    let heard = false;
    try {
      const stream = await client.settings.repairHermes({ language }, { signal: own.signal });
      for await (const event of stream) {
        heard = true;
        if (event.type === "line" || event.type === "note") {
          setLines((kept) => [...kept, event].slice(-KEPT));
          continue;
        }
        if (event.type === "failed") end = event.problem;
        else if (event.restarts) end = "restarting";
        else end = event.reachable ? "done" : "notDone";
        break;
      }
    } catch {
      // The page left or lost the server; the repair goes on there.
    }
    if (end === "restarting") setEnding("restarting");
    // Without an end from the server, what it reaches once it answers again tells how it went.
    if (end === "restarting" || (!end && heard))
      end = (await reachAfterRestart(client, own.signal)) ? "done" : "notDone";
    controller.current = null;
    setRunning(false);
    if (own.signal.aborted) return;
    if (end === "done") {
      setEnding(null);
      tell({ tone: "success", text: t("settings.repair.done") });
      void queryClient.invalidateQueries();
    } else setEnding(end ?? "failed");
  }, [client, i18n, queryClient, t, tell]);

  return { lines, ending, running, start };
}

/** Which machines' Bots an update or a repair would stop. */
export function useRiskText(risk: MaintenanceRisk): string {
  const { t, i18n } = useTranslation();
  const names = joinList(
    risk.map(({ machine, bots }) => {
      const name = machine ?? t("settings.unknownMachine");
      return bots.length ? `${name} (${joinList(bots, i18n.language)})` : name;
    }),
    i18n.language,
  );
  return t("settings.maintenanceRisk", { names });
}

/** The repair as a page out of reach of Hermes offers it, with what Hermes says is wrong. */
export function useHermesOffline() {
  const repair = useRepair();
  const found = useHermesReach(!repair.running).data;
  const repairable = found?.repairable === true && !found.reachable && !found.risk?.length;
  return {
    repair,
    repairable,
    reason: repairable ? found.reason : null,
    risk: found?.risk?.length ? found.risk : null,
    busy: repair.running || found?.repairing === true,
  };
}

/** Whether the owner can repair a connection to Hermes that is down now. */
export function useRepairOffer(): boolean {
  const reach = useHermesReach();
  return reach.data?.reachable === false && reach.data.repairable;
}

export type HermesProgress = Extract<HermesUpdateEvent, { type: "progress" }>;
export type HermesEnding =
  | { kind: "restarting"; version: string | null }
  | { kind: "done"; version: string | null; note: string | null }
  | { kind: "notReached" }
  | { kind: "failed"; problem: "refused" | "failed" | "lost"; message: string | null }
  | { kind: "cancelled" }
  | { kind: "notInstalled" };

/** How long the page waits before it follows an update again after losing the server's stream. */
const RECONNECT_MS = 1_500;
/** How many times in a row the server may be silent while an update is followed. */
const SILENT_TRIES = 60;

/**
 * Starts Hermes's update, or follows the one running, until it ends: through Novogent's restart on
 * the new Hermes when it needs one and through a lost connection, after which every query refreshes.
 */
function useHermesUpdate() {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<HermesProgress | null>(null);
  const [ending, setEnding] = useState<HermesEnding | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const follow = useCallback(
    async (start: boolean, untested = false) => {
      if (controller.current) return;
      const own = new AbortController();
      controller.current = own;
      setEnding(null);
      const key = orpc.settings.hermesUpdate.queryKey();
      const before = queryClient.getQueryData<HermesUpdateInfo>(key)?.current ?? null;
      const language = pickLanguage([i18n.language]);
      let end: Extract<HermesUpdateEvent, { type: "done" | "failed" | "cancelled" }> | null = null;
      let heard = !start;
      let silent = 0;
      for (let first = true; ; first = false) {
        try {
          const stream = await client.settings.updateHermes(
            { language, start: start && first, untested },
            { signal: own.signal },
          );
          for await (const event of stream) {
            heard = true;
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
        if (now) {
          silent = 0;
          queryClient.setQueryData(key, now);
          if (!now.updating) {
            // It ended while nobody listened; the version tells that it went in.
            if (heard && before && now.current !== before)
              end = { type: "done", version: now.current, note: null, restarts: false };
            break;
          }
        } else if (!heard || ++silent > SILENT_TRIES) break;
        await pause(RECONNECT_MS, own.signal);
      }
      if (end?.type === "done" && end.restarts) {
        setProgress(null);
        setEnding({ kind: "restarting", version: end.version });
        if (!(await reachAfterRestart(client, own.signal)) && !own.signal.aborted) {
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
    [client, i18n, orpc, queryClient],
  );

  const choose = useCallback(
    async (choice: "stopWork" | "cancel") => {
      const done =
        choice === "stopWork"
          ? await client.settings.stopWorkForHermesUpdate().catch(() => null)
          : await client.settings.cancelHermesUpdate().catch(() => null);
      if (!done?.ok) tell({ tone: "error", text: t("settings.hermesUpdate.passed") });
    },
    [client, t, tell],
  );

  return { progress, ending, follow, choose, running: progress !== null };
}

/** Whether a newer Hermes exists, and its update from here for the company's owner. */
export function useHermesUpdatePanel() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const info = useQuery({
    ...orpc.settings.hermesUpdate.queryOptions(),
    retry: false,
    staleTime: 10 * 60_000,
    ...quietly,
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
  return {
    found,
    untested,
    /** The owner may start it now. */
    offer: found?.available === true && found.way === "here" && !busy && !found.risk?.length,
    start: () => void follow(true, untested),
    progress: update.progress,
    ending: update.ending,
    choose: (choice: "stopWork" | "cancel") => void update.choose(choice),
    line: info.isPending
      ? t("settings.server.checking")
      : !found
        ? t("settings.server.updateUnknown")
        : untested
          ? found.target
            ? t("settings.hermesUpdate.untested", { version: found.target })
            : t("settings.hermesUpdate.untestedAny")
          : found.available
            ? found.behind
              ? t("settings.server.behind", { count: found.behind })
              : t("settings.server.updateAvailable")
            : t("settings.server.upToDate"),
  };
}

/** Where a running update stands, in words. */
export function useHermesProgressWords({ phase, working, waitLeftS }: HermesProgress) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), ...quietly });
  const names = joinList(
    working.map((profile) => bots.data?.find((bot) => bot.id === profile)?.name ?? profile),
    i18n.language,
  );
  return {
    line:
      phase === "waiting"
        ? names
          ? t("settings.hermesUpdate.waiting", { names })
          : t("settings.hermesUpdate.waitingAnyone")
        : t(`settings.hermesUpdate.${phase}`),
    left:
      phase === "waiting" && waitLeftS !== null
        ? t("settings.hermesUpdate.waitLeft", { count: Math.max(1, Math.ceil(waitLeftS / 60)) })
        : null,
  };
}

/** How an update ended, in words; a `fault` leaves the owner with the repair. */
export function useHermesEndingWords(ending: HermesEnding) {
  const { t } = useTranslation();
  return {
    fault: ending.kind === "failed" || ending.kind === "notReached",
    line:
      ending.kind === "restarting" || ending.kind === "done"
        ? ending.version
          ? t(`settings.hermesUpdate.${ending.kind}Version`, { version: ending.version })
          : t(`settings.hermesUpdate.${ending.kind}`)
        : ending.kind === "failed"
          ? t(`settings.hermesUpdate.${ending.problem}`)
          : t(`settings.hermesUpdate.${ending.kind}`),
    /** Hermes's own words, technical and English, folded away. */
    says: ending.kind === "done" ? ending.note : ending.kind === "failed" ? ending.message : null,
  };
}

/** What an installed Hermes newer than this Novogent was tested with affects. */
export function useAheadWords(found: NonNullable<HermesUpdateInfo["untested"]>) {
  const { t, i18n } = useTranslation();
  return found.affected.length
    ? t("settings.hermesUpdate.aheadAffected", {
        parts: joinList(
          found.affected.map(({ part }) => t(`settings.hermesUpdate.part.${part}`)),
          i18n.language,
        ),
      })
    : t(`settings.hermesUpdate.${found.checked ? "aheadFine" : "aheadUnknown"}`);
}
