import { companyMain } from "@novogent/api/schemas/bot-id";
import type { ConfigIssues, LogLevelChoice, LogSource } from "@novogent/api/schemas/health";
import type { Pressure, ServerStatus } from "@novogent/api/schemas/settings";
import { useTranslation } from "@novogent/i18n";
import {
  onlineManager,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";

import type { RosterState } from "../react/use-roster.ts";
import { useApi } from "./api.ts";
import { type HomeChoiceState, homeOf } from "./bots-home.ts";
import { useHermesReach } from "./server-hermes.ts";
import { useAccessStatus, useFormat, type HealthTone } from "./settings.ts";

// The server page of Settings and its logs, for the company's owner.

const quietly = { meta: { ownErrorState: true } } as const;

/** The primary's repair and Novogent log still work when its Hermes cannot supply a roster. */
export function useServerHomeOf(home: string, roster: RosterState, choice: HomeChoiceState) {
  const primary = home === "primary";
  const options = new Map(choice.options);
  const main = options.get("primary");
  if (main?.disabled)
    options.set("primary", { value: main.value, label: main.label, disabled: false });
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

export type ServerHome = ReturnType<typeof useServerHomeOf>;

const TONES: Record<Pressure, HealthTone> = {
  ok: "success",
  unknown: "success",
  elevated: "warning",
  critical: "danger",
};

/** How one computer's Hermes is doing, and whether the page shows its repair instead. */
export function useDiagnosis({ primary, defaultBot, choice: { home } }: ServerHome) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const format = useFormat();
  const status = useQuery({
    ...orpc.settings.server.queryOptions({ input: primary ? undefined : { home } }),
    retry: 1,
    ...quietly,
  });
  const capabilities = useQuery({
    ...orpc.capabilities.read.queryOptions({ input: { home } }),
    retry: 1,
    ...quietly,
  });
  // A second gateway probe during discovery consumes the last HTTP connection on a cold desktop.
  // Once status settles, also check whether the server can attach to this Hermes.
  const reach = useHermesReach(primary && !status.isPending);
  const failed = status.isError || (primary && reach.data?.reachable === false);
  return {
    status,
    capabilities,
    failed,
    /** The primary's Hermes is out of reach, which its owner may repair. */
    offline: failed && primary && onlineManager.isOnline(),
    retry: () => {
      void status.refetch();
      void capabilities.refetch();
      if (primary) void reach.refetch();
    },
    mainName:
      defaultBot?.name ?? t(primary ? "settings.mainBot.fallback" : "accounts.machine.defaultBot"),
    /** Memory or disk: what is free, with a note when Hermes reports pressure. */
    room: (kind: "memory" | "disk", usage: ServerStatus["memory"]) => ({
      /** Whether there is a reading, so an unknown one is not marked as fine. */
      known: usage.freeMb !== null && usage.totalMb !== null,
      tone: TONES[usage.pressure],
      words:
        usage.freeMb !== null && usage.totalMb !== null
          ? t("settings.server.free", {
              free: format.megabytes(usage.freeMb),
              total: format.megabytes(usage.totalMb),
            })
          : t("settings.server.unknown"),
      note:
        usage.pressure === "critical"
          ? t(`settings.server.${kind}Critical`)
          : usage.pressure === "elevated"
            ? t(`settings.server.${kind}Elevated`)
            : null,
    }),
  };
}

/** The problems in each Bot's settings, with a way back for a Bot that runs in Codex. */
export function useConfigIssues(home: string, bots: readonly { id: string; name: string }[]) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = orpc.settings.configIssues.queryOptions({ input: { home } });
  // A Bot may have repaired one since the page was last open.
  const query = useQuery({ ...options, retry: 1, refetchOnMount: "always", ...quietly });
  const names = new Map(bots.map((bot) => [bot.id, bot.name]));
  const nameOf = (botId: string) => names.get(botId) ?? "";
  const leave = useMutation({
    mutationFn: (botId: string) => client.settings.leaveCodex({ botId }),
    onSuccess: (next: ConfigIssues, botId) => {
      queryClient.setQueryData(options.queryKey, next);
      tell({
        tone: "success",
        text: t("settings.health.codexLeft", { name: nameOf(botId) }),
      });
    },
    onError: () => tell({ tone: "error", text: t("settings.health.codexFailed") }),
  });
  const issues = query.data?.issues ?? [];
  const inCodex = query.data?.inCodex ?? [];
  return {
    query,
    failed:
      query.isError ||
      issues.some(({ botId }) => !names.has(botId)) ||
      inCodex.some((botId) => !names.has(botId)),
    issues,
    inCodex,
    count: issues.length + inCodex.length,
    nameOf,
    leave: (botId: string) => leave.mutate(botId),
    /** The Bot being taken out of Codex now. */
    leaving: leave.isPending ? leave.variables : null,
  };
}

/** How often the page reads the audit again while Hermes runs it. */
const AUDIT_POLL_MS = 2_000;

/** Hermes's security check of the packages it runs on. */
export function useSecurityAudit(home: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const format = useFormat();
  const queryClient = useQueryClient();
  const options = orpc.settings.securityAudit.queryOptions({ input: { home } });
  const query = useQuery({
    ...options,
    retry: 1,
    refetchInterval: ({ state }) => (state.data?.state === "running" ? AUDIT_POLL_MS : false),
    ...quietly,
  });
  const run = useMutation({
    mutationFn: () => client.settings.runSecurityAudit({ home }),
    onSuccess: (next) => queryClient.setQueryData(options.queryKey, next),
    onError: () => tell({ tone: "error", text: t("settings.health.auditStartFailed") }),
  });
  const last = query.data;
  const running = last?.state === "running" || run.isPending;
  const at = last && last.state !== "never" && !running ? last.at : null;
  return {
    query,
    last,
    running,
    run: () => run.mutate(),
    summary: !last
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
                }),
    when:
      at === null
        ? null
        : t("settings.health.auditAt", {
            day: format.day(new Date(at)),
            time: format.time(new Date(at)),
          }),
  };
}

const AWAKE_MODES = ["off", "working", "always"] as const;
/** While Bots work, the hold follows their work, so the line under the choice is read again. */
const WORKING_REFRESH_MS = 15_000;

/** Whether the server keeps its computer awake: off, while Bots work or always. */
export function useKeepAwake(home: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = orpc.settings.keepAwake.queryOptions({ input: { home } });
  const query = useQuery({
    ...options,
    ...quietly,
    refetchInterval: ({ state }) => (state.data?.mode === "working" ? WORKING_REFRESH_MS : false),
  });
  const change = useMutation(
    orpc.settings.setKeepAwake.mutationOptions({
      onSuccess: (next) => queryClient.setQueryData(options.queryKey, next),
      onError: () => tell({ tone: "error", text: t("settings.keepAwake.failed") }),
    }),
  );
  return {
    query,
    busy: change.isPending,
    value: change.isPending ? change.variables.mode : (query.data?.mode ?? "off"),
    options: AWAKE_MODES.map((mode) => ({
      value: mode,
      label: t(`settings.keepAwake.${mode}`),
      hint: t(`settings.keepAwake.${mode}Hint`),
      disabled: change.isPending,
    })),
    set: (mode: (typeof AWAKE_MODES)[number]) => change.mutate({ home, mode }),
    line: `${t(query.data?.holding ? "settings.keepAwake.holding" : "settings.keepAwake.resting")} ${t("settings.keepAwake.lid")}`,
  };
}

/**
 * The workspaces this installation runs, null where it runs no others. `open` takes the person to
 * one of them; its address can carry a setup code, so it stays out of the mutation cache.
 */
export function useServerWorkspaces(show: (url: string) => void | Promise<void>) {
  const { client, orpc } = useApi();
  const list = useQuery({
    ...orpc.workspaces.list.queryOptions(),
    ...quietly,
    retry: false,
  });
  const open = useMutation({
    retry: false,
    mutationFn: async (id: string) => {
      const { url } = await client.workspaces.open({ id });
      await show(url);
    },
    onError: () => list.refetch(),
  });
  return {
    list,
    refresh: () => void list.refetch(),
    open: (id: string) => {
      if (!open.isPending) open.mutate(id);
    },
    opening: open.isPending ? open.variables : null,
    failed: open.isError ? open.variables : null,
  };
}

const SOURCES: readonly LogSource[] = ["errors", "agent", "gateway", "mcp", "update", "server"];
const LEVELS: readonly LogLevelChoice[] = ["all", "info", "warning", "error"];
/** How long typing rests before the search is read. */
const SEARCH_REST_MS = 300;

/** Whether a line of a log tells of an error, which the page marks. */
export const isErrorLine = (line: string) => / (ERROR|CRITICAL) /.test(line);

/**
 * The newest lines of Hermes's logs, each Bot's, and of Novogent's own server where its
 * installation keeps one: the log, the Bot, the lowest level and words to look for narrow them.
 */
export function useServerLog({ choice, primary, bots, defaultBot }: ServerHome) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  const available = primary || choice.available;
  const [source, setSource] = useState<LogSource>("errors");
  const [chosenBot, setBot] = useState<string | null>(null);
  const [level, setLevel] = useState<LogLevelChoice>("all");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const rest = setTimeout(() => setSearch(typed.trim()), SEARCH_REST_MS);
    return () => clearTimeout(rest);
  }, [typed]);
  const wanted = chosenBot ?? defaultBot?.id;
  const botId = choice.available ? (bots.find((bot) => bot.id === wanted)?.id ?? null) : null;
  const ofHermes = source !== "server";
  const log = useQuery({
    ...orpc.settings.serverLog.queryOptions({
      input:
        !owner || !available || (source === "server" && !primary)
          ? skipToken
          : source === "server"
            ? { source, search }
            : botId
              ? { source, botId, level, search }
              : skipToken,
    }),
    ...quietly,
  });
  return {
    log,
    available,
    ofHermes,
    source,
    setSource,
    sources: SOURCES.filter((each) => primary || each !== "server").map((value) => ({
      value,
      label: t(`settings.logs.sources.${value}`),
    })),
    botId,
    setBot,
    level,
    setLevel,
    levels: LEVELS.map((value) => ({ value, label: t(`settings.logs.levels.${value}`) })),
    typed,
    setTyped,
    failed: log.isError || (ofHermes && !botId && choice.status !== "loading"),
    refresh: () => (ofHermes && !botId ? choice.retry() : void log.refetch()),
  };
}
