import type { DatasetView } from "@novogent/api/schemas/data";
import { useDatasetForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { useBotOptions } from "@/components/bot-options";
import { useBotNames } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";

/** One dataset in a sheet: what it is, and who keeps it for how long to change. */
export function DatasetSheet({
  dataset,
  open,
  onOpenChange,
}: {
  dataset: DatasetView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const done = () => onOpenChange(false);
  return (
    <Sheet open={open && dataset !== null} onClose={done} title={dataset?.title ?? ""}>
      <View className="px-4 pb-2">
        {dataset ? <DatasetForm key={dataset.id} dataset={dataset} onDone={done} /> : null}
      </View>
    </Sheet>
  );
}

function DatasetForm({ dataset, onDone }: { dataset: DatasetView; onDone: () => void }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const { time } = useRosterWords();
  const botName = useBotNames();
  const form = useDatasetForm(dataset, onDone);
  const bots = useBotOptions(roster.rows.flatMap((row) => (row.bot ? [row.bot] : [])));
  const facts = [
    [t("data.sheet.place"), form.place],
    [t("data.sheet.source"), dataset.source],
    [
      t("data.sheet.freshAt"),
      dataset.found ? time(dataset.freshAt, Date.now()) : t("data.missing"),
    ],
  ];
  return (
    <View className="gap-5">
      <Text size="subhead" tone="ink-2">
        {dataset.about}
      </Text>
      <View className="gap-3">
        {facts.map(([name, value]) => (
          <View key={name} accessible>
            <Text size="footnote" tone="ink-2">
              {name}
            </Text>
            <Text size="subhead">{value}</Text>
          </View>
        ))}
      </View>
      {dataset.canEdit ? (
        <>
          <Select
            testID="dataset-keeper"
            label={t("data.sheet.keeper")}
            value={form.keeper}
            options={bots}
            onChange={form.setKeeper}
          />
          <View className="gap-1.5">
            <Select
              testID="dataset-valid"
              label={t("data.sheet.valid")}
              value={form.valid}
              options={form.ages}
              onChange={form.setValid}
            />
            <Text size="footnote" tone="ink-2">
              {t("data.sheet.validHint")}
            </Text>
          </View>
          {form.mayWake ? (
            <View className="flex-row items-center gap-3">
              <View className="flex-1">
                <Text size="subhead">{t("data.sheet.wakes")}</Text>
                <Text size="footnote" tone="ink-2">
                  {t("data.sheet.wakesHint")}
                </Text>
              </View>
              <Switch
                testID="dataset-wakes"
                label={`${t("data.sheet.wakes")}, ${t("data.sheet.wakesHint")}`}
                checked={form.wakes}
                onCheckedChange={form.setWakes}
              />
            </View>
          ) : null}
          {form.failure ? (
            <Notice tone="danger" icon={TriangleAlert}>
              {form.failure}
            </Notice>
          ) : null}
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Button
              testID="remove-dataset"
              variant="quietDanger"
              busy={form.removing}
              disabled={form.busy}
              onPress={form.remove}
            >
              {t("data.sheet.remove")}
            </Button>
            <Button
              testID="save-dataset"
              variant="primary"
              busy={form.saving}
              disabled={form.busy || !form.changed}
              onPress={form.save}
            >
              {t("data.sheet.save")}
            </Button>
          </View>
        </>
      ) : (
        <Text size="footnote" tone="ink-2">
          {t("data.sheet.readOnly", { bot: botName(dataset.keeper) })}
        </Text>
      )}
    </View>
  );
}
