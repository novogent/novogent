import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { engineJob, intentFor, prettyModel, useLocalSetup } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Cpu, MemoryStick, Power, Wrench } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useFormat } from "@/components/settings/format";
import { ListGroup, Row, Tile } from "@/components/settings/list";
import { LocalModelRemove } from "@/components/settings/local-model-remove";
import { LocalModelRow, Progress } from "@/components/settings/local-model-row";
import {
  ModelHome,
  homeSearch,
  modelSearch,
  useModelBot,
  useModelHome,
} from "@/components/settings/model-home";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/local-models")({
  validateSearch: modelSearch,
  component: LocalModelsScreen,
});

/** How often the screen rereads Hermes while a job moves; settled, it reads on focus only. */
const MOVING_MS = 1000;

const moving = (overview: LocalModelsOverview | undefined) =>
  overview?.jobs.some((job) => job.status === "running") ?? false;

function LocalModelsScreen() {
  const { t } = useTranslation();
  const { home } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SettingsPage
      title={t("localModels.title")}
      intro={t("localModels.intro")}
      backSearch={homeSearch(home ?? "primary")}
    >
      <ModelHome
        home={home}
        onChange={(next) => void navigate({ search: homeSearch(next), replace: true })}
      >
        <LocalModels />
      </ModelHome>
    </SettingsPage>
  );
}

function LocalModels() {
  const { t } = useTranslation();
  const { home, toast } = useModelHome();
  const queryClient = useQueryClient();
  const format = useFormat();
  const overview = useQuery({
    ...orpc.localModels.overview.queryOptions({ input: { home } }),
    meta: { ownErrorState: true },
    refetchInterval: (query) => (moving(query.state.data) ? MOVING_MS : false),
  });
  const models = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home } }),
    retry: false,
    meta: { ownErrorState: true },
  });
  const mainName = useModelBot()?.name ?? t("accounts.machine.defaultBot");

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.localModels.key({ input: { home } }) });
  }, [queryClient, home]);
  const setup = useLocalSetup(client, home, overview.data, refresh);
  const [asking, setAsking] = useState<LocalModel | null>(null);
  const [shownAsk, setShownAsk] = useState<LocalModel | null>(null);
  if (asking && asking !== shownAsk) setShownAsk(asking);

  const refuse = useCallback(
    (code: string | null) => {
      toast.error(
        code === "MODEL_UNKNOWN"
          ? t("localModels.refused.unknown")
          : code === "MODEL_TOO_BIG"
            ? t("localModels.refused.tooBig")
            : code === "HERMES_MANAGED"
              ? t("localModels.refused.managed")
              : t("localModels.refused.other"),
      );
    },
    [t, toast],
  );
  useEffect(() => {
    if (setup.refusal) refuse(setup.refusal);
  }, [setup.refusal, refuse]);

  const job = useMutation({
    mutationFn: async (
      action:
        | { kind: "pause" | "resume" | "cancel"; job: LocalJob }
        | { kind: "use"; variant: string }
        | { kind: "engine" },
    ) => {
      if (action.kind === "engine") return client.localModels.installEngine({ home });
      if (action.kind === "use") return client.localModels.use({ home, variant: action.variant });
      return client.localModels[action.kind]({ home, jobId: action.job.id });
    },
    onSuccess: refresh,
    onError: (error) => refuse(error instanceof ORPCError ? error.code : null),
  });

  const [removing, setRemoving] = useState<LocalModel | null>(null);
  const [shownRemove, setShownRemove] = useState<LocalModel | null>(null);
  if (removing && removing !== shownRemove) setShownRemove(removing);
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
    onError: (error) => refuse(error instanceof ORPCError ? error.code : null),
  });
  const power = useMutation({
    mutationFn: (on: boolean) => client.localModels.setEngine({ home, on }),
    onSuccess: (_, on) =>
      toast.success(t(on ? "localModels.engineTurnedOn" : "localModels.engineTurnedOff")),
    onError: (error) => refuse(error instanceof ORPCError ? error.code : null),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: orpc.localModels.key({ input: { home } }) }),
  });

  useSettledToasts(overview.isFetchedAfterMount ? overview.data : undefined, mainName);

  const data = overview.data;
  const noModel = models.isSuccess && models.data.defaultModel === null;
  const engine = data ? engineJob(data) : undefined;
  const engineMoving = engine?.status === "running" || engine?.status === "paused";

  return (
    <>
      {overview.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : overview.isError || !data ? (
        <LoadError
          message={t("localModels.loadError")}
          retry={t("common.retry")}
          onRetry={() => void overview.refetch()}
        />
      ) : !data.supported ? (
        <EmptyState>{t("localModels.unsupported")}</EmptyState>
      ) : (
        <>
          {!data.canChange ? <Notice>{t("localModels.readOnly")}</Notice> : null}

          <ListGroup title={t("localModels.machine")}>
            <Row
              icon={
                <Tile>
                  <Cpu />
                </Tile>
              }
              title={t("localModels.graphics")}
              wrap
              subtitle={
                data.hardware?.gpu ? (
                  <>
                    <span className="block">{data.hardware.gpu}</span>
                    <span className="block">
                      {data.hardware.unified
                        ? t("localModels.unified")
                        : t("localModels.graphicsMemory", {
                            size: format.bytes(data.hardware.graphicsMemory),
                          })}
                    </span>
                  </>
                ) : (
                  t("localModels.noGraphics")
                )
              }
            />
            <Row
              icon={
                <Tile>
                  <MemoryStick />
                </Tile>
              }
              title={t("localModels.memory")}
              wrap
              subtitle={
                data.hardware
                  ? t("localModels.memoryLine", {
                      free: format.bytes(data.hardware.memoryFree),
                      total: format.bytes(data.hardware.memoryTotal),
                    })
                  : undefined
              }
            />
            <Row
              icon={
                <Tile>
                  <Wrench />
                </Tile>
              }
              title={t("localModels.engine")}
              wrap
              subtitle={
                engineMoving
                  ? t("localModels.installing")
                  : data.engine.installed
                    ? data.engine.updateAvailable
                      ? t("localModels.engineUpdate")
                      : t("localModels.engineReady")
                    : t("localModels.engineMissing")
              }
              trailing={
                data.canChange &&
                !engineMoving &&
                (!data.engine.installed || data.engine.updateAvailable) ? (
                  <Button
                    size="sm"
                    disabled={job.isPending || setup.busy}
                    onClick={() => job.mutate({ kind: "engine" })}
                  >
                    {data.engine.installed
                      ? t("localModels.updateEngine")
                      : t("localModels.installEngine")}
                  </Button>
                ) : undefined
              }
            />
            {data.engine.installed &&
            (data.engine.on || data.models.some((model) => model.downloaded)) ? (
              <Row
                icon={
                  <Tile>
                    <Power />
                  </Tile>
                }
                title={t("localModels.engineOn")}
                wrap
                subtitle={t("localModels.engineOnNote")}
                trailing={
                  <Switch
                    id="local-engine-on"
                    label={t("localModels.engineOn")}
                    checked={power.isPending ? power.variables : data.engine.on}
                    disabled={!data.canChange || engineMoving}
                    busy={power.isPending}
                    onCheckedChange={(on) => power.mutate(on)}
                  />
                }
              />
            ) : null}
          </ListGroup>
          {engine && engineMoving ? (
            <div className="-mt-6 px-4">
              <Progress
                job={engine}
                name={t("localModels.engine")}
                canChange={data.canChange}
                busy={job.isPending}
                onPause={() => job.mutate({ kind: "pause", job: engine })}
                onResume={() => job.mutate({ kind: "resume", job: engine })}
              />
            </div>
          ) : null}

          {data.models.length === 0 ? (
            <EmptyState>{t("localModels.empty")}</EmptyState>
          ) : (
            <ListGroup title={t("localModels.catalog")}>
              {data.models.map((model) => (
                <LocalModelRow
                  key={model.id}
                  model={model}
                  overview={data}
                  mainName={mainName}
                  busy={
                    job.isPending ||
                    onDisk.isPending ||
                    (setup.busy && setup.intent?.modelId === model.id)
                  }
                  actions={{
                    download: setAsking,
                    use: (m) => m.variant && job.mutate({ kind: "use", variant: m.variant }),
                    pause: (j) => job.mutate({ kind: "pause", job: j }),
                    resume: (j) => job.mutate({ kind: "resume", job: j }),
                    cancel: (j) => {
                      if (setup.intent?.modelId === j.modelId) setup.forget();
                      job.mutate({ kind: "cancel", job: j });
                    },
                    downloaded: {
                      unload: (m) => onDisk.mutate({ kind: "unload", model: m }),
                      remove: setRemoving,
                    },
                  }}
                />
              ))}
            </ListGroup>
          )}

          {shownRemove ? (
            <LocalModelRemove
              model={shownRemove}
              open={removing !== null}
              busy={onDisk.isPending}
              onClose={() => setRemoving(null)}
              onRemove={() => onDisk.mutate({ kind: "remove", model: shownRemove })}
            />
          ) : null}

          <Sheet
            open={asking !== null}
            onOpenChange={(open) => !open && setAsking(null)}
            title={t("localModels.confirmTitle", { name: shownAsk?.name ?? "" })}
            description={t("localModels.confirmBody", {
              size: format.bytes(shownAsk?.sizeBytes ?? 0),
            })}
          >
            <div className="grid gap-2 pt-2">
              {noModel ? (
                <p className="pb-2 text-subhead text-ink-2">
                  {t("localModels.confirmUse", { bot: mainName })}
                </p>
              ) : null}
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  if (shownAsk) setup.begin(intentFor(shownAsk.id, noModel, data));
                  setAsking(null);
                }}
              >
                {t("localModels.confirm")}
              </Button>
              <Button size="lg" onClick={() => setAsking(null)}>
                {t("accounts.cancel")}
              </Button>
            </div>
          </Sheet>
        </>
      )}
    </>
  );
}

/** Says so when a download or a switch this screen watched comes to an end. */
function useSettledToasts(overview: LocalModelsOverview | undefined, mainName: string) {
  const { t } = useTranslation();
  const { home, toast } = useModelHome();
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
  }, [overview, mainName, t, toast, home, queryClient]);
}
