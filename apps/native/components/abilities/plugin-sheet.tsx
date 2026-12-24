import type { BotPlugin, PluginKey } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import {
  useOnePluginUpdate,
  usePluginKeyField,
  usePluginKeys,
  useRemovePlugin,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Check, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { SecretField } from "@/components/connections/fields";

/** One installed plugin for an owner: its update with what it answers, its keys, its removal. */
export function PluginSheet({
  botId,
  name,
  plugin,
  update,
  open,
  onClose,
}: {
  botId: string;
  name: string;
  plugin: BotPlugin;
  /** Its newer version, when there is one; null when the catalog does not number it. */
  update: { version: string | null } | undefined;
  open: boolean;
  onClose: () => void;
}) {
  const title = readableName(plugin.name);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <View className="gap-6 px-5 pt-1">
        {plugin.description ? (
          <Text size="subhead" tone="ink-2">
            {plugin.description}
          </Text>
        ) : null}
        <UpdatePart botId={botId} name={name} plugin={plugin} update={update} title={title} />
        <PluginKeys botId={botId} plugin={plugin.name} />
        <RemovePart botId={botId} name={name} plugin={plugin} title={title} onClose={onClose} />
      </View>
    </Sheet>
  );
}

function UpdatePart({
  botId,
  name,
  plugin,
  update,
  title,
}: {
  botId: string;
  name: string;
  plugin: BotPlugin;
  update: { version: string | null } | undefined;
  title: string;
}) {
  const { t } = useTranslation();
  const { running, notes, done, asks, refused, failed, started, run } = useOnePluginUpdate(
    botId,
    plugin.name,
  );
  // Hermes's own words, which stay in English.
  const said = notes.map((note) => (
    <Text key={note} size="footnote" tone="ink-2" accessibilityLanguage="en">
      {note}
    </Text>
  ));

  if (done)
    return (
      <View accessibilityLiveRegion="polite" className="flex-row items-center gap-1.5">
        <Icon icon={Check} size={16} tone="success" />
        <Text size="subhead" tone="ink-2" className="flex-1">
          {t(`abilities.plugins.${done}`, { plugin: title })}
        </Text>
      </View>
    );
  if (!update && !started) return null;
  return (
    <View className="gap-3">
      {asks || refused ? (
        <View accessibilityRole="alert" className="gap-1.5 rounded-xl bg-fill-1 px-4 py-3">
          <View className="flex-row gap-2">
            <Icon icon={TriangleAlert} size={16} tone="warning" />
            <Text size="subhead" className="flex-1">
              {t(`abilities.plugins.${asks ?? "refused"}`, { name })}
            </Text>
          </View>
          {said}
        </View>
      ) : failed ? (
        <View accessibilityRole="alert" className="gap-1">
          <Text size="footnote" tone="danger">
            {t("abilities.plugins.updateFailed", { plugin: title })}
          </Text>
          {said}
        </View>
      ) : null}
      {refused ? null : (
        <Button testID="plugin-update" variant="primary" size="lg" busy={running} onPress={run}>
          {running
            ? t("abilities.plugins.updating")
            : asks
              ? t("abilities.plugins.updateAnyway")
              : update?.version
                ? t("abilities.plugins.updateTo", { version: update.version })
                : t("abilities.plugins.update")}
        </Button>
      )}
    </View>
  );
}

/** The keys an installed plugin reads, each saved or with a field to add it. */
export function PluginKeys({ botId, plugin }: { botId: string; plugin: string }) {
  const { t } = useTranslation();
  const keys = usePluginKeys(botId, plugin);
  if (keys.isError)
    return (
      <Text size="footnote" tone="ink-2">
        {t("abilities.plugins.keysFailed")}
      </Text>
    );
  if (!keys.data || keys.data.length === 0) return null;
  return (
    <View className="gap-3">
      <Text size="subhead" strong accessibilityRole="header">
        {t("abilities.plugins.keys")}
      </Text>
      {keys.data.map((key) => (
        <KeyField key={key.name} botId={botId} plugin={plugin} item={key} />
      ))}
    </View>
  );
}

function KeyField({ botId, plugin, item }: { botId: string; plugin: string; item: PluginKey }) {
  const { t } = useTranslation();
  const field = usePluginKeyField(botId, plugin, item);
  if (item.saved)
    return (
      <View accessible className="flex-row items-center gap-1.5">
        <Icon icon={Check} size={16} tone="success" />
        <Text size="subhead" className="shrink">
          {item.name}
        </Text>
        <Text size="subhead" tone="ink-2">
          {t("abilities.plugins.keySaved")}
        </Text>
      </View>
    );
  return (
    <View className="gap-3">
      <SecretField
        id={`plugin-key-${item.name}`}
        label={item.name}
        value={field.value}
        onChange={field.setValue}
        onSubmitEditing={field.save}
        maxLength={8192}
      />
      <Button
        testID={`plugin-key-save-${item.name}`}
        disabled={!field.ready}
        busy={field.saving}
        onPress={field.save}
      >
        {t("abilities.plugins.keySave")}
      </Button>
    </View>
  );
}

/** Removal asks once: a plugin from its own address, its settings and its sign-in do not come back. */
function RemovePart({
  botId,
  name,
  plugin,
  title,
  onClose,
}: {
  botId: string;
  name: string;
  plugin: BotPlugin;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { busy, remove } = useRemovePlugin(botId, plugin.name, onClose);
  if (!asking)
    return (
      <Button testID="plugin-remove" variant="quietDanger" onPress={() => setAsking(true)}>
        {t("abilities.plugins.remove", { plugin: title })}
      </Button>
    );
  return (
    <View className="gap-3 rounded-2xl bg-danger-soft p-5">
      <View className="gap-1">
        <Text strong accessibilityRole="header" accessibilityLiveRegion="polite">
          {t("abilities.plugins.removeTitle", { plugin: title })}
        </Text>
        <Text size="subhead" tone="ink-2">
          {t("abilities.plugins.removeBody", { name })}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button testID="plugin-remove-confirm" variant="danger" busy={busy} onPress={remove}>
          {t("abilities.plugins.removeConfirm")}
        </Button>
        <Button variant="quiet" disabled={busy} onPress={() => setAsking(false)}>
          {t("abilities.plugins.keep")}
        </Button>
      </View>
    </View>
  );
}
