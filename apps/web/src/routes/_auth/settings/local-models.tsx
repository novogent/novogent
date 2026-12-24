import type { LocalModel } from "@novogent/api/schemas/local-models";
import { useLocalModels } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { createFileRoute } from "@tanstack/react-router";
import { Cpu, MemoryStick, Power, Wrench } from "lucide-react";
import { useState } from "react";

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

export const Route = createFileRoute("/_auth/settings/local-models")({
  validateSearch: modelSearch,
  component: LocalModelsScreen,
});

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
  const format = useFormat();
  const mainName = useModelBot()?.name ?? t("accounts.machine.defaultBot");
  const page = useLocalModels(useModelHome(), mainName);
  const { overview, engine, asking, removing } = page;
  const [shownAsk, setShownAsk] = useState<LocalModel | null>(null);
  if (asking && asking !== shownAsk) setShownAsk(asking);
  const [shownRemove, setShownRemove] = useState<LocalModel | null>(null);
  if (removing && removing !== shownRemove) setShownRemove(removing);
  const data = overview.data;
  const { job } = engine;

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
              subtitle={engine.line}
              trailing={
                engine.canInstall ? (
                  <Button size="sm" disabled={engine.busy} onClick={engine.install}>
                    {data.engine.installed
                      ? t("localModels.updateEngine")
                      : t("localModels.installEngine")}
                  </Button>
                ) : undefined
              }
            />
            {engine.hasSwitch ? (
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
                    checked={engine.on}
                    disabled={!data.canChange || job !== null}
                    busy={engine.switching}
                    onCheckedChange={engine.set}
                  />
                }
              />
            ) : null}
          </ListGroup>
          {job ? (
            <div className="-mt-6 px-4">
              <Progress
                job={job}
                name={t("localModels.engine")}
                canChange={data.canChange}
                busy={page.jobBusy}
                onPause={() => page.control("pause", job)}
                onResume={() => page.control("resume", job)}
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
                  busy={page.waiting(model)}
                  actions={page.actions}
                />
              ))}
            </ListGroup>
          )}

          {shownRemove ? (
            <LocalModelRemove
              model={shownRemove}
              open={removing !== null}
              busy={page.onDiskBusy}
              onClose={page.closeRemove}
              onRemove={() => page.remove(shownRemove)}
            />
          ) : null}

          <Sheet
            open={asking !== null}
            onOpenChange={(open) => !open && page.closeAsk()}
            title={t("localModels.confirmTitle", { name: shownAsk?.name ?? "" })}
            description={t("localModels.confirmBody", {
              size: format.bytes(shownAsk?.sizeBytes ?? 0),
            })}
          >
            <div className="grid gap-2 pt-2">
              {page.noModel ? (
                <p className="pb-2 text-subhead text-ink-2">
                  {t("localModels.confirmUse", { bot: mainName })}
                </p>
              ) : null}
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  if (shownAsk) page.download(shownAsk);
                }}
              >
                {t("localModels.confirm")}
              </Button>
              <Button size="lg" onClick={page.closeAsk}>
                {t("accounts.cancel")}
              </Button>
            </div>
          </Sheet>
        </>
      )}
    </>
  );
}
