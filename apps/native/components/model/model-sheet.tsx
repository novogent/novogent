import { THINKING_LEVELS } from "@novogent/api/schemas/models";
import { canThink, modelCount, samePick } from "@novogent/core";
import {
  LEAD_CHOICE,
  type RoutineTarget,
  useModelChoice,
  usePickerOptions,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useRef, useState } from "react";
import { View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";

import { HelpersRow, HelpersSheet } from "./helpers-model";
import { ModelList, ModelWarnings } from "./model-list";

/**
 * What a Bot thinks with: its thinking level and its model, picked from the services this
 * installation has connected. Pinned models sit on top of every list. A model Hermes warns of asks
 * once, with the reasons, before it is used. Connecting a service is not done here. With `routine`,
 * the pick is pinned on that routine's runs, and "the Bot's own" clears the pin.
 */
export function ModelSheet({
  open,
  onOpenChange,
  bot,
  query,
  routine,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: { id: string; name: string; hue: number };
  /** The search the sheet opens with ("/model sonnet" opens it searching for "sonnet"). */
  query?: string;
  routine?: RoutineTarget;
}) {
  const { t } = useTranslation();
  const owner = useBotRights(bot.id).may("owner");
  const [helpers, setHelpers] = useState(false);
  const toHelpers = useRef(false);
  return (
    <>
      <Sheet
        open={open}
        onClose={() => onOpenChange(false)}
        onGone={() => {
          if (toHelpers.current) setHelpers(true);
          toHelpers.current = false;
        }}
        title={t("models.title")}
      >
        <View className="gap-6 px-4 pb-4">
          <Text size="subhead" tone="ink-2" className="px-1">
            {t(routine ? "models.routineDescription" : "models.description", { name: bot.name })}
          </Text>
          <ModelPicker
            bot={bot}
            routine={routine}
            initialQuery={query ?? ""}
            onDone={() => onOpenChange(false)}
            onHelpers={
              owner && !routine
                ? () => {
                    toHelpers.current = true;
                    onOpenChange(false);
                  }
                : undefined
            }
          />
        </View>
      </Sheet>
      <HelpersSheet open={helpers} onOpenChange={setHelpers} bot={bot} />
    </>
  );
}

function ModelPicker({
  bot,
  routine,
  initialQuery,
  onDone,
  onHelpers,
}: {
  bot: { id: string; name: string };
  routine?: RoutineTarget;
  initialQuery: string;
  onDone: () => void;
  /** Opens the helpers' own model; absent for whoever may not change it. */
  onHelpers?: () => void;
}) {
  const { t } = useTranslation();
  const options = usePickerOptions(bot.id);
  const { pinned, saving, asking, choose, think } = useModelChoice(bot, routine, onDone);

  if (options.isPending) return <ListSkeleton rows={4} />;
  // A later read that fails keeps the list already shown.
  const { data } = options;
  if (!data)
    return <LoadError message={t("models.loadError")} onRetry={() => void options.refetch()} />;

  const current = pinned ? pinned.model : data.current;
  const thinking = pinned ? pinned.thinking : data.thinking;

  return (
    <>
      {modelCount(data.groups) > 0 && canThink(data.groups, current ?? data.current) ? (
        <View className="gap-2">
          <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
            {t("models.thinking")}
          </Text>
          <Segmented
            legend={t("models.thinking")}
            value={thinking}
            onChange={(level) => void think(level)}
            options={THINKING_LEVELS.map((level) => ({
              value: level,
              label: t(`models.levels.${level}`),
            }))}
          />
          <Text size="footnote" tone="ink-2" className="px-1">
            {t(`models.hints.${thinking}`, { name: bot.name })}
          </Text>
        </View>
      ) : null}
      {onHelpers && modelCount(data.groups) > 0 ? (
        <HelpersRow bot={bot} onOpen={onHelpers} />
      ) : null}
      {asking ? (
        <ModelWarnings
          model={asking.pick.model}
          warnings={asking.warnings}
          busy={saving !== null}
          onConfirm={() => void choose(asking.pick, true)}
        />
      ) : null}
      <ModelList
        botId={bot.id}
        options={data}
        current={current}
        saving={saving}
        initialQuery={initialQuery}
        onPick={(pick) => (samePick(current, pick) ? onDone() : void choose(pick))}
        onLeave={onDone}
        lead={
          pinned
            ? {
                label: t("models.botsOwn", { name: bot.name }),
                selected: pinned.model === null,
                busy: saving === LEAD_CHOICE,
                onPick: () => (pinned.model === null ? onDone() : void choose(null)),
              }
            : undefined
        }
      />
    </>
  );
}
