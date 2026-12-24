import type { LocalModel } from "@novogent/api/schemas/local-models";
import { useLocalModels } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Cpu, Info, MemoryStick, Power, Wrench } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useFormat } from "@/components/settings/format";
import { LocalModelRemove } from "@/components/settings/local-model-remove";
import { LocalModelRow, Progress } from "@/components/settings/local-model-row";
import {
  ModelHome,
  modelSearch,
  useModelBot,
  useModelHome,
} from "@/components/settings/model-home";
import { Block } from "@/components/settings/server-parts";
import { SettingsPage } from "@/components/settings/settings-page";

/** The models that run on a company computer itself: its hardware, its engine and the catalog. */
export default function LocalModelsScreen() {
  const { t } = useTranslation();
  const { home } = modelSearch(useLocalSearchParams());
  const router = useRouter();
  return (
    <SettingsPage title={t("localModels.title")} intro={t("localModels.intro")}>
      <ModelHome
        home={home}
        onChange={(next) => router.setParams({ home: next === "primary" ? undefined : next })}
      >
        <LocalModels />
      </ModelHome>
    </SettingsPage>
  );
}

/** The last model a sheet was about, so its words stay while the sheet leaves. */
function useLast(model: LocalModel | null): LocalModel | null {
  const [last, setLast] = useState(model);
  if (model && model !== last) setLast(model);
  return model ?? last;
}

function LocalModels() {
  const { t } = useTranslation();
  const scope = useModelHome();
  const format = useFormat();
  const mainName = useModelBot()?.name ?? t("accounts.machine.defaultBot");
  const page = useLocalModels(scope, mainName);
  const { overview, engine, asking, removing } = page;
  const asked = useLast(asking);
  const going = useLast(removing);
  const { data } = overview;

  if (overview.isPending) return <ListSkeleton rows={4} />;
  if (overview.isError || !data)
    return (
      <LoadError message={t("localModels.loadError")} onRetry={() => void overview.refetch()} />
    );
  if (!data.supported) return <EmptyState title={t("localModels.unsupported")} />;
  const { hardware } = data;
  const { job } = engine;
  return (
    <>
      {data.canChange ? null : <Notice icon={Info}>{t("localModels.readOnly")}</Notice>}
      <ListGroup title={t("localModels.machine")}>
        <Row
          leading={<Tile icon={Cpu} />}
          title={t("localModels.graphics")}
          subtitle={
            hardware?.gpu
              ? [
                  hardware.gpu,
                  hardware.unified
                    ? t("localModels.unified")
                    : t("localModels.graphicsMemory", {
                        size: format.bytes(hardware.graphicsMemory),
                      }),
                ].join("\n")
              : t("localModels.noGraphics")
          }
        />
        <Row
          leading={<Tile icon={MemoryStick} />}
          title={t("localModels.memory")}
          subtitle={
            hardware
              ? t("localModels.memoryLine", {
                  free: format.bytes(hardware.memoryFree),
                  total: format.bytes(hardware.memoryTotal),
                })
              : undefined
          }
        />
        <Row
          leading={<Tile icon={Wrench} />}
          title={t("localModels.engine")}
          subtitle={engine.line}
          trailing={
            engine.canInstall ? (
              <Button
                testID="install-engine"
                size="sm"
                disabled={engine.busy}
                onPress={engine.install}
              >
                {t(
                  data.engine.installed ? "localModels.updateEngine" : "localModels.installEngine",
                )}
              </Button>
            ) : undefined
          }
        />
        {job ? (
          <Block>
            <Progress
              job={job}
              name={t("localModels.engine")}
              canChange={data.canChange}
              busy={page.jobBusy}
              onPause={() => page.control("pause", job)}
              onResume={() => page.control("resume", job)}
            />
          </Block>
        ) : null}
        {engine.hasSwitch ? (
          <Row
            leading={<Tile icon={Power} />}
            title={t("localModels.engineOn")}
            subtitle={t("localModels.engineOnNote")}
            trailing={
              <Switch
                testID="local-engine-on"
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

      {data.models.length === 0 ? (
        <EmptyState title={t("localModels.empty")} />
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

      {going ? (
        <LocalModelRemove
          model={going}
          open={removing !== null}
          busy={page.onDiskBusy}
          onClose={page.closeRemove}
          onRemove={() => page.remove(going)}
        />
      ) : null}

      <Sheet
        open={asking !== null}
        onClose={page.closeAsk}
        title={t("localModels.confirmTitle", { name: asked?.name ?? "" })}
        footer={
          <View className="gap-2">
            <Button
              testID="confirm-download"
              variant="primary"
              size="lg"
              onPress={() => {
                if (asked) page.download(asked);
              }}
            >
              {t("localModels.confirm")}
            </Button>
            <Button size="lg" onPress={page.closeAsk}>
              {t("accounts.cancel")}
            </Button>
          </View>
        }
      >
        <View className="gap-3 px-5 pb-2">
          <Text size="subhead" tone="ink-2">
            {t("localModels.confirmBody", { size: format.bytes(asked?.sizeBytes ?? 0) })}
          </Text>
          {page.noModel ? (
            <Text size="subhead" tone="ink-2">
              {t("localModels.confirmUse", { bot: mainName })}
            </Text>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}
