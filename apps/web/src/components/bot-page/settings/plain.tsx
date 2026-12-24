import type { HermesSettingView } from "@novogent/api/schemas/hermes-settings";
import type { KnownSetting, SETTING_GROUPS } from "@novogent/core";
import { shownSettings, useKnownSetting } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useId } from "react";

import { ListGroup } from "@/components/settings/list";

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
  const { name, busy, standard } = control;
  const id = useId();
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
          {control.note}
        </p>
        {standard ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-2">
            <p className="text-footnote text-ink-2">{standard.text}</p>
            <Button
              variant="quiet"
              size="sm"
              data-action="reset"
              aria-label={t("botSettings.resetNamed", { setting: name })}
              disabled={busy}
              onClick={standard.reset}
            >
              {t("botSettings.reset")}
            </Button>
          </div>
        ) : null}
      </div>
      {setting.as === "switch" ? (
        <Switch
          checked={control.on}
          onCheckedChange={control.change}
          label={name}
          describedBy={`${id}-note`}
          busy={busy}
        />
      ) : (
        <Select
          name={setting.name}
          className="w-44 flex-none"
          aria-labelledby={id}
          aria-describedby={`${id}-note`}
          disabled={busy}
          value={control.chosen}
          options={control.options}
          onValueChange={control.pick}
        />
      )}
    </li>
  );
}
