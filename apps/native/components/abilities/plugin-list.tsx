import type { BotPlugin } from "@novogent/api/schemas/abilities";
import { countOn, readableName } from "@novogent/core";
import { useBotPlugins } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Ellipsis, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { failureOf, LoadProblem } from "@/components/memory/load-state";

import { PluginSheet } from "./plugin-sheet";
import { PluginStoreSheet } from "./plugin-store-sheet";
import { Lines, NothingYet, Section } from "./section";

/** The plugins installed into the Bot, each on or off, and the way to Hermes's plugin catalog. */
export function PluginList({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [storeOpen, setStoreOpen] = useState(false);
  const page = useBotPlugins(botId);
  const { plugins, owner, updateOf } = page;
  // The plugin stays while its sheet leaves.
  const [opened, setOpened] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const shown = plugins.data?.find((plugin) => plugin.name === opened);

  return (
    <Section
      id="plugins"
      title={t("abilities.plugins.title")}
      count={
        plugins.data && plugins.data.length > 0
          ? t("abilities.on", { count: countOn(plugins.data) })
          : null
      }
    >
      {plugins.isPending ? (
        <ListSkeleton rows={2} />
      ) : plugins.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(plugins.error)}
          message={t("abilities.plugins.loadFailed")}
          onRetry={() => void plugins.refetch()}
        />
      ) : plugins.data.length === 0 ? (
        <NothingYet>{t("abilities.plugins.empty", { name })}</NothingYet>
      ) : (
        <>
          {page.ownerOnly ? (
            <Text size="footnote" tone="ink-2" className="px-1">
              {t("abilities.plugins.ownerOnly")}
            </Text>
          ) : null}
          <ListGroup>
            {plugins.data.map((plugin) => (
              <PluginRow
                key={plugin.name}
                plugin={plugin}
                locked={!owner}
                busy={page.pending.has(plugin.name)}
                hasUpdate={updateOf(plugin.name) !== undefined}
                needsYou={page.needsYou(plugin.name)}
                onToggle={(on) => page.turn(plugin, on)}
                onOpen={() => {
                  setOpened(plugin.name);
                  setOpen(true);
                }}
              />
            ))}
          </ListGroup>
          {page.auto !== null ? (
            <ListGroup footer={t("abilities.plugins.autoNote")}>
              <Row
                title={t("abilities.plugins.auto")}
                trailing={
                  <Switch
                    testID="plugins-auto"
                    checked={page.auto}
                    label={t("abilities.plugins.auto")}
                    disabled={!owner}
                    busy={page.autoBusy}
                    onCheckedChange={page.setAuto}
                  />
                }
              />
              {page.updatable ? (
                <Row
                  testID="plugins-update-all"
                  title={t(
                    page.updating ? "abilities.plugins.updating" : "abilities.plugins.updateAll",
                  )}
                  disabled={page.updating}
                  onPress={page.updateAll}
                />
              ) : null}
            </ListGroup>
          ) : null}
          {page.updateFailed ? (
            <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
              {t("abilities.plugins.updateAllFailed")}
            </Text>
          ) : page.updated ? (
            <View accessibilityLiveRegion="polite" className="px-1">
              <Lines
                lines={
                  page.updated.length === 0
                    ? [t("abilities.plugins.allCurrent")]
                    : page.updated.map((line) => line.text)
                }
              />
            </View>
          ) : null}
        </>
      )}

      {plugins.isError ? null : (
        <ListGroup>
          <Row
            testID="plugin-store"
            leading={<Tile icon={Plus} />}
            title={t("abilities.plugins.open")}
            onPress={() => setStoreOpen(true)}
          />
        </ListGroup>
      )}
      {shown ? (
        <PluginSheet
          key={shown.name}
          botId={botId}
          name={name}
          plugin={shown}
          update={updateOf(shown.name)}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <PluginStoreSheet botId={botId} name={name} open={storeOpen} onOpenChange={setStoreOpen} />
    </Section>
  );
}

function PluginRow({
  plugin,
  locked,
  busy,
  hasUpdate,
  needsYou,
  onToggle,
  onOpen,
}: {
  plugin: BotPlugin;
  locked: boolean;
  busy: boolean;
  hasUpdate: boolean;
  /** Updating every plugin left this one for a person to decide. */
  needsYou: boolean;
  onToggle: (on: boolean) => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const title = readableName(plugin.name);
  return (
    <View testID={`plugin-${plugin.name}`} className="flex-row items-center gap-2 px-4 py-2.5">
      <View className="flex-1 gap-0.5">
        <Text size="subhead">{title}</Text>
        {plugin.description ? (
          <Text size="footnote" tone="ink-2" numberOfLines={3}>
            {plugin.description}
          </Text>
        ) : null}
        {plugin.removed ? (
          <Text size="footnote" tone="warning">
            {t("abilities.plugins.removed")}
          </Text>
        ) : plugin.fromCatalog ? null : (
          <Text size="footnote" tone="ink-2">
            {t("abilities.plugins.fromGit")}
          </Text>
        )}
        {hasUpdate ? (
          <Text size="footnote" strong>
            {t(needsYou ? "abilities.plugins.needsYou" : "abilities.plugins.hasUpdate")}
          </Text>
        ) : null}
      </View>
      {locked ? null : (
        <IconButton
          testID={`plugin-options-${plugin.name}`}
          icon={Ellipsis}
          label={t("abilities.plugins.manage", { plugin: title })}
          onPress={onOpen}
        />
      )}
      <Switch
        testID={`plugin-switch-${plugin.name}`}
        checked={plugin.on}
        label={title}
        disabled={locked}
        busy={busy}
        onCheckedChange={onToggle}
      />
    </View>
  );
}
