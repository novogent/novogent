import type { HermesSettingView } from "@novogent/api/schemas/hermes-settings";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useId } from "react";

import { ListGroup } from "@/components/settings/list";

import {
  SETTING_GROUPS,
  choicesOf,
  plainValue,
  useSettingWords,
  type KnownSetting,
  type SettingValue,
} from "./known";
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
  return SETTING_GROUPS.map((group) => {
    const rows = group.settings.flatMap((setting: KnownSetting) => {
      // A setting this Hermes does not have, or a rule holds, is not a control here.
      const view = settings.find(({ key }) => key === setting.key);
      return view && !view.held ? [{ setting, view }] : [];
    });
    if (rows.length === 0) return null;
    return (
      <ListGroup
        key={group.id}
        title={t(`botSettings.groups.${group.id}`)}
        footer={notes[group.id]}
      >
        {rows.map(({ setting, view }) => (
          <SettingRow key={setting.key} botId={botId} setting={setting} view={view} />
        ))}
      </ListGroup>
    );
  });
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
  const { words } = useSettingWords();
  const { save, fail } = useSaveSetting(botId);
  const id = useId();
  const name = t(`botSettings.known.${setting.name}`);
  // The choice shows at once and goes back when the save fails.
  const value = save.isPending ? save.variables.value : view.value;
  const change = (next: SettingValue) => {
    if (!save.isPending) save.mutate({ key: setting.key, name, value: next }, { onError: fail });
  };
  const now = plainValue(setting, value);
  const changed = now !== plainValue(setting, view.standard);
  const values = choicesOf(setting, value);
  return (
    <li
      data-setting={setting.key}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 not-first:separator-t"
    >
      <div className="min-w-0 flex-1 basis-48">
        <p id={id} className="text-body">
          {name}
        </p>
        <p id={`${id}-note`} className="mt-0.5 text-footnote text-pretty text-ink-2">
          {t(`botSettings.known.${setting.name}Note`)}
        </p>
        {changed ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-2">
            <p className="text-footnote text-ink-2">
              {t("botSettings.standard", { value: words(setting, view.standard) })}
            </p>
            <Button
              variant="quiet"
              size="sm"
              data-action="reset"
              aria-label={t("botSettings.resetNamed", { setting: name })}
              disabled={save.isPending}
              onClick={() => change(view.standard as SettingValue)}
            >
              {t("botSettings.reset")}
            </Button>
          </div>
        ) : null}
      </div>
      {setting.as === "switch" ? (
        <Switch
          checked={now === true}
          onCheckedChange={change}
          label={name}
          describedBy={`${id}-note`}
          busy={save.isPending}
        />
      ) : (
        <Select
          name={setting.name}
          className="w-44 flex-none"
          aria-labelledby={id}
          aria-describedby={`${id}-note`}
          disabled={save.isPending}
          value={JSON.stringify(now)}
          options={values.map((each) => ({
            value: JSON.stringify(each),
            label: words(setting, each),
          }))}
          onValueChange={(next) => {
            const picked = values.find((each) => JSON.stringify(each) === next);
            if (picked !== undefined && picked !== now) change(picked as SettingValue);
          }}
        />
      )}
    </li>
  );
}
