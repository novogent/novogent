import type { HermesSettingView } from "@novogent/api/schemas/hermes-settings";
import type { KnownSetting, SETTING_GROUPS } from "@novogent/core";
import { shownSettings, useKnownSetting } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { useSaveSetting } from "./save";

/** The settings a person would change, in plain words and groups; each change is saved at once. */
export function PlainSettings({
  botId,
  settings,
}: {
  botId: string;
  settings: readonly HermesSettingView[];
}) {
  const { t } = useTranslation();
  const notes: Partial<Record<(typeof SETTING_GROUPS)[number]["id"], string>> = {
    summary: t("botSettings.summaryNote"),
    helpers: t("botSettings.helpersNote"),
  };
  return shownSettings(settings).map((group) => (
    <ListGroup key={group.id} title={t(`botSettings.groups.${group.id}`)} footer={notes[group.id]}>
      {group.rows.map(({ setting, view }) => (
        <SettingRow key={setting.key} botId={botId} setting={setting} view={view} />
      ))}
    </ListGroup>
  ));
}

function SettingRow({
  botId,
  setting,
  view,
}: {
  botId: string;
  setting: KnownSetting;
  view: HermesSettingView;
}) {
  const { t } = useTranslation();
  const control = useKnownSetting(useSaveSetting(botId), setting, view);
  const { name, note, busy, standard, options, chosen } = control;
  const value = options.find((option) => option.value === chosen)?.label;
  return (
    <View testID={`setting-${setting.key}`} className="gap-2 px-4 py-3">
      <View className="flex-row items-center gap-4">
        <View className="flex-1">
          <Text size="subhead">{name}</Text>
          <Text size="footnote" tone="ink-2">
            {note}
          </Text>
        </View>
        {setting.as === "switch" ? (
          <Switch
            checked={control.on}
            onCheckedChange={control.change}
            label={`${name}, ${note}`}
            busy={busy}
          />
        ) : null}
      </View>
      {setting.as === "switch" ? null : (
        <Select
          label={name}
          value={chosen}
          options={options}
          onChange={control.pick}
          trigger={(open) => (
            <Pressable
              testID={`setting-${setting.key}-value`}
              accessibilityRole="combobox"
              accessibilityLabel={name}
              accessibilityHint={note}
              accessibilityValue={{ text: value }}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={open}
              className={`min-h-11 flex-row items-center gap-1 self-start rounded-full bg-fill-1 px-4 active:bg-fill-2 ${
                busy ? "opacity-60" : ""
              }`}
            >
              <Text size="subhead" className="shrink">
                {value}
              </Text>
              <Icon icon={ChevronDown} size={16} tone="ink-3" />
            </Pressable>
          )}
        />
      )}
      {standard ? (
        <View className="flex-row flex-wrap items-center gap-x-2">
          <Text size="footnote" tone="ink-2">
            {standard.text}
          </Text>
          <Button
            variant="quiet"
            size="sm"
            accessibilityLabel={t("botSettings.resetNamed", { setting: name })}
            disabled={busy}
            onPress={standard.reset}
          >
            {t("botSettings.reset")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
