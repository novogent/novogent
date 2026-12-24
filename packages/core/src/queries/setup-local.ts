import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { engineJob, fitOf, intentFor, useLocalSetup } from "../index.ts";
import { useApi } from "./api.ts";

/** How often the card rereads Hermes while a download or the engine moves. */
const MOVING_MS = 1000;
/** Models the card offers: the ones that fit, recommended first. */
const OFFERED = 3;

const moving = (overview: LocalModelsOverview | undefined) =>
  overview?.jobs.some((job) => job.status === "running") ?? false;

const REFUSED = {
  MODEL_UNKNOWN: "localModels.refused.unknown",
  MODEL_TOO_BIG: "localModels.refused.tooBig",
  HERMES_MANAGED: "localModels.refused.managed",
} as const;

const isRefused = (code: string): code is keyof typeof REFUSED => Object.hasOwn(REFUSED, code);

/**
 * A model on the server itself, set up in one tap: the engine when it is missing, the download with
 * its real progress, then the main Bot switched to it. The jobs belong to Hermes, so an app opened
 * again finds them still running. `onConnected` runs once the picked model is the one it thinks with.
 */
export function useLocalStart(onConnected: (name: string) => void) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.localModels.overview.queryOptions({ input: { home: "primary" } }),
    meta: { ownErrorState: true },
    refetchInterval: (query) => (moving(query.state.data) ? MOVING_MS : false),
  });
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: orpc.localModels.key({ input: { home: "primary" } }),
    });
  }, [queryClient, orpc]);
  const setup = useLocalSetup(client, "primary", overview.data, refresh);
  const [chosen, setChosen] = useState<string | null>(null);
  const job = useMutation({
    mutationFn: async (
      action:
        | { kind: "pause" | "resume" | "cancel"; job: LocalJob }
        | { kind: "use"; variant: string },
    ): Promise<unknown> =>
      action.kind === "use"
        ? client.localModels.use({ home: "primary", variant: action.variant })
        : client.localModels[action.kind]({ home: "primary", jobId: action.job.id }),
    onSuccess: refresh,
  });

  const data = overview.data;
  // Done once the model the person picked is the one the main Bot thinks with; said once.
  const told = useRef<string | null>(null);
  useEffect(() => {
    const model = data?.models.find((each) => each.id === chosen);
    if (!model?.variant || data?.active !== model.variant || told.current === model.id) return;
    told.current = model.id;
    onConnected(model.name);
  }, [data, chosen, onConnected]);

  const engine = data ? engineJob(data) : null;
  const refusal =
    setup.refusal ?? (job.error instanceof ORPCError ? job.error.code : job.error ? "" : null);
  const control = (kind: "pause" | "resume" | "cancel") => (moved: LocalJob) =>
    job.mutate({ kind, job: moved });

  return {
    overview,
    offered: (data?.models ?? [])
      .filter((model) => fitOf(model) !== "tooBig")
      .sort((a, b) => Number(b.recommended) - Number(a.recommended))
      .slice(0, OFFERED),
    /** The engine's own download, while it runs or stands paused. */
    installing: engine?.status === "running" || engine?.status === "paused" ? engine : null,
    busy: job.isPending,
    /** Whether a request for this model is on its way. */
    waiting: (model: LocalModel) =>
      job.isPending || (setup.busy && setup.intent?.modelId === model.id),
    /** Something was asked for, and Hermes shows no work on it yet. */
    starting: setup.intent !== null && !moving(data),
    refusal:
      refusal === null
        ? null
        : isRefused(refusal)
          ? REFUSED[refusal]
          : ("localModels.refused.other" as const),
    actions: {
      download: (model: LocalModel) => {
        if (!data) return;
        setChosen(model.id);
        setup.begin(intentFor(model.id, true, data));
      },
      use: (model: LocalModel) => {
        if (!model.variant) return;
        setChosen(model.id);
        job.mutate({ kind: "use", variant: model.variant });
      },
      pause: control("pause"),
      resume: control("resume"),
      cancel: (moved: LocalJob) => {
        if (setup.intent?.modelId === moved.modelId) setup.forget();
        control("cancel")(moved);
      },
    },
  };
}
