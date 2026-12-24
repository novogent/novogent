import type { Bot } from "@novogent/api/schemas/bots";
import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  engineJob,
  intentFor,
  prettyModel,
  progressOf,
  timeLeftOf,
  useLocalSetup,
} from "../index.ts";
import { useApi } from "./api.ts";
import { homeOf } from "./bots-home.ts";
import { useFormat } from "./settings.ts";

// Models that run on a company computer itself, as the page that keeps them shows them.

/** How often the screen rereads Hermes while a job moves; settled, it reads on focus only. */
const MOVING_MS = 1000;

const moving = (overview: LocalModelsOverview | undefined) =>
  overview?.jobs.some((job) => job.status === "running") ?? false;

const REFUSED = {
  MODEL_UNKNOWN: "localModels.refused.unknown",
  MODEL_TOO_BIG: "localModels.refused.tooBig",
  HERMES_MANAGED: "localModels.refused.managed",
} as const;

const isRefused = (code: string): code is keyof typeof REFUSED => Object.hasOwn(REFUSED, code);

/** The computer a page is about, and how it tells of what happens on that one. */
interface LocalModelsHome {
  home: string;
  toast: { success: (text: string) => unknown; error: (text: string) => unknown };
}

type JobAction =
  | { kind: "pause" | "resume" | "cancel"; job: LocalJob }
  | { kind: "use"; variant: string }
  | { kind: "engine" };

/** One computer's catalog, its engine, and everything the owner may do with them. */
export function useLocalModels({ home, toast }: LocalModelsHome, mainName: string) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.localModels.overview.queryOptions({ input: { home } }),
    meta: { ownErrorState: true },
    refetchInterval: ({ state }) => (moving(state.data) ? MOVING_MS : false),
  });
  const models = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home } }),
    retry: false,
    meta: { ownErrorState: true },
  });
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.localModels.key({ input: { home } }) });
  }, [queryClient, orpc, home]);
  const setup = useLocalSetup(client, home, overview.data, refresh);

  const refuse = (code: string | null) =>
    toast.error(t(code && isRefused(code) ? REFUSED[code] : "localModels.refused.other"));
  const refused = (error: unknown) => refuse(error instanceof ORPCError ? error.code : null);
  const sayRefusal = useRef(refuse);
  useEffect(() => {
    sayRefusal.current = refuse;
  });
  useEffect(() => {
    if (setup.refusal) sayRefusal.current(setup.refusal);
  }, [setup.refusal]);

  const job = useMutation({
    mutationFn: async (action: JobAction): Promise<unknown> => {
      if (action.kind === "engine") return client.localModels.installEngine({ home });
      if (action.kind === "use") return client.localModels.use({ home, variant: action.variant });
      return client.localModels[action.kind]({ home, jobId: action.job.id });
    },
    onSuccess: refresh,
    onError: refused,
  });

  const [asking, setAsking] = useState<LocalModel | null>(null);
  const [removing, setRemoving] = useState<LocalModel | null>(null);
  const onDisk = useMutation({
    mutationFn: async ({ kind, model }: { kind: "remove" | "unload"; model: LocalModel }) => {
      if (model.variant) await client.localModels[kind]({ home, variant: model.variant });
    },
    onSuccess: (_, { kind, model }) => {
      refresh();
      setRemoving(null);
      toast.success(
        t(kind === "remove" ? "localModels.removed" : "localModels.unloaded", {
          name: model.name,
        }),
      );
    },
    onError: refused,
  });
  const power = useMutation({
    mutationFn: (on: boolean) => client.localModels.setEngine({ home, on }),
    onSuccess: (_, on) =>
      toast.success(t(on ? "localModels.engineTurnedOn" : "localModels.engineTurnedOff")),
    onError: refused,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: orpc.localModels.key({ input: { home } }) }),
  });

  const settled = overview.isFetchedAfterMount ? overview.data : undefined;
  useSettledNotes(settled, mainName, { home, toast });

  const data = overview.data;
  const engine = data ? engineJob(data) : undefined;
  const engineMoving = engine?.status === "running" || engine?.status === "paused";
  /** The computer has no model yet, so the downloaded one becomes the main Bot's. */
  const noModel = models.isSuccess && models.data.defaultModel === null;
  return {
    overview,
    noModel,
    engine: {
      /** Its own download, while it runs or stands paused. */
      job: engineMoving ? engine : null,
      line: !data
        ? ""
        : engineMoving
          ? t("localModels.installing")
          : data.engine.installed
            ? data.engine.updateAvailable
              ? t("localModels.engineUpdate")
              : t("localModels.engineReady")
            : t("localModels.engineMissing"),
      canInstall:
        data?.canChange === true &&
        !engineMoving &&
        (!data.engine.installed || data.engine.updateAvailable),
      busy: job.isPending || setup.busy,
      install: () => job.mutate({ kind: "engine" }),
      hasSwitch:
        data?.engine.installed === true &&
        (data.engine.on || data.models.some((model) => model.downloaded)),
      on: power.isPending ? power.variables : data?.engine.on === true,
      switching: power.isPending,
      set: (on: boolean) => power.mutate(on),
    },
    jobBusy: job.isPending,
    control: (kind: "pause" | "resume", moved: LocalJob) => job.mutate({ kind, job: moved }),
    /** Whether a request for this model is on its way. */
    waiting: (model: LocalModel) =>
      job.isPending || onDisk.isPending || (setup.busy && setup.intent?.modelId === model.id),
    actions: {
      download: setAsking,
      use: (model: LocalModel) => {
        if (model.variant) job.mutate({ kind: "use", variant: model.variant });
      },
      pause: (moved: LocalJob) => job.mutate({ kind: "pause", job: moved }),
      resume: (moved: LocalJob) => job.mutate({ kind: "resume", job: moved }),
      cancel: (moved: LocalJob) => {
        if (setup.intent?.modelId === moved.modelId) setup.forget();
        job.mutate({ kind: "cancel", job: moved });
      },
      downloaded: {
        unload: (model: LocalModel) => onDisk.mutate({ kind: "unload", model }),
        remove: setRemoving,
      },
    },
    /** The model whose download is asked about. */
    asking,
    closeAsk: () => setAsking(null),
    download: (model: LocalModel) => {
      if (data) setup.begin(intentFor(model.id, noModel, data));
      setAsking(null);
    },
    removing,
    closeRemove: () => setRemoving(null),
    remove: (model: LocalModel) => onDisk.mutate({ kind: "remove", model }),
    onDiskBusy: onDisk.isPending,
  };
}

/** Says so when a download or a switch this screen watched comes to an end. */
function useSettledNotes(
  overview: LocalModelsOverview | undefined,
  mainName: string,
  { home, toast }: LocalModelsHome,
) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const seen = useRef(new Map<string, LocalJob["status"]>());
  useEffect(() => {
    if (!overview) return;
    for (const job of overview.jobs) {
      const before = seen.current.get(job.id);
      seen.current.set(job.id, job.status);
      if (before !== "running" || job.status !== "done") continue;
      if (job.kind === "download") {
        const model = overview.models.find((m) => m.id === job.modelId);
        toast.success(t("localModels.downloaded", { name: model?.name ?? job.modelId ?? "" }));
      } else if (job.kind === "switch" && job.modelId) {
        void queryClient.invalidateQueries({
          queryKey: orpc.accounts.overview.key({ input: { home } }),
        });
        toast.success(
          t("localModels.switched", { bot: mainName, model: prettyModel(job.modelId) }),
        );
      }
    }
  }, [overview, mainName, t, toast, home, orpc, queryClient]);
}

/** How far a download is, in words and as a share of one. */
export function useJobWords(job: LocalJob) {
  const { t } = useTranslation();
  const format = useFormat();
  const fraction = progressOf(job);
  const percent = fraction === null ? "" : format.percent(fraction);
  const left = timeLeftOf(job.etaSeconds);
  const paused = job.status === "paused";
  return {
    fraction,
    paused,
    status: paused
      ? t("localModels.paused", { percent })
      : fraction === null
        ? t("localModels.preparing")
        : t("localModels.downloading", { percent }),
    eta: paused
      ? t("localModels.pausedNote")
      : !left
        ? ""
        : left.kind === "underMinute"
          ? t("localModels.underMinute")
          : left.kind === "minutes"
            ? t("localModels.minutesLeft", { count: left.count })
            : t("localModels.hoursLeft", { count: left.count }),
  };
}

/** The Bots set to a downloaded model, joined in the page's language; empty for none. */
export function useModelUsers(model: LocalModel, home: string, bots: readonly Bot[]): string {
  const { i18n } = useTranslation();
  return joinList(
    bots.flatMap((bot) =>
      homeOf(bot) === home && model.variant !== null && bot.model === model.variant ? bot.name : [],
    ),
    i18n.language,
  );
}
