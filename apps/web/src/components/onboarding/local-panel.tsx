import type { LocalJob, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { engineJob, fitOf, intentFor, useLocalSetup } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { LocalModelRow, Progress, type RowActions } from "@/components/settings/local-model-row";
import { ListSkeleton, LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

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
const refusalKey = (code: string) =>
  isRefused(code) ? REFUSED[code] : "localModels.refused.other";

/**
 * A model on the server itself, set up in one tap: the engine when it is missing, the download
 * with its real progress, then the main Bot switched to it. The jobs belong to Hermes, so a reload
 * finds them still running. Settings' "Models on this computer" has the whole catalog.
 */
export function LocalPanel({
  mainName,
  onConnected,
}: {
  mainName: string;
  onConnected: (name: string) => void;
}) {
  const { t } = useTranslation();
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
  }, [queryClient]);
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
    const model = data?.models.find((m) => m.id === chosen);
    if (!model?.variant || data?.active !== model.variant || told.current === model.id) return;
    told.current = model.id;
    onConnected(model.name);
  }, [data, chosen, onConnected]);

  if (overview.isPending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (overview.isError || !data) {
    return (
      <LoadError
        message={t("localModels.loadError")}
        retry={t("common.retry")}
        onRetry={() => void overview.refetch()}
      />
    );
  }
  if (!data.supported) {
    return (
      <p className="text-subhead text-pretty text-ink-2">
        {t("onboarding.connect.localUnsupported")}
      </p>
    );
  }

  const offered = data.models
    .filter((model) => fitOf(model) !== "tooBig")
    .sort((a, b) => Number(b.recommended) - Number(a.recommended))
    .slice(0, OFFERED);
  const engine = engineJob(data);
  const refusal =
    setup.refusal ?? (job.error instanceof ORPCError ? job.error.code : job.error ? "" : null);

  if (offered.length === 0) {
    return (
      <p className="text-subhead text-pretty text-ink-2">{t("onboarding.connect.localEmpty")}</p>
    );
  }

  const control = (kind: "pause" | "resume" | "cancel") => (moved: LocalJob) =>
    job.mutate({ kind, job: moved });
  const actions: RowActions = {
    download: (model) => {
      setChosen(model.id);
      setup.begin(intentFor(model.id, true, data));
    },
    use: (model) => {
      if (!model.variant) return;
      setChosen(model.id);
      job.mutate({ kind: "use", variant: model.variant });
    },
    pause: control("pause"),
    resume: control("resume"),
    cancel: (moved) => {
      if (setup.intent?.modelId === moved.modelId) setup.forget();
      control("cancel")(moved);
    },
  };
  const installing = engine?.status === "running" || engine?.status === "paused" ? engine : null;

  return (
    <div className="space-y-3">
      {installing ? (
        <Progress
          job={installing}
          name={t("localModels.engine")}
          canChange={data.canChange}
          busy={job.isPending}
          onPause={() => actions.pause(installing)}
          onResume={() => actions.resume(installing)}
        />
      ) : null}
      <ul className="card overflow-hidden">
        {offered.map((model) => (
          <LocalModelRow
            key={model.id}
            model={model}
            overview={data}
            mainName={mainName}
            busy={job.isPending || (setup.busy && setup.intent?.modelId === model.id)}
            actions={actions}
          />
        ))}
      </ul>
      {setup.intent && !moving(data) ? (
        <p role="status" className="px-4 text-footnote text-ink-2">
          {t("onboarding.connect.localStarting")}
        </p>
      ) : null}
      {refusal !== null ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t(refusalKey(refusal))}
        </p>
      ) : null}
    </div>
  );
}
