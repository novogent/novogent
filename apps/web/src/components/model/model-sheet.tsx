import { THINKING_LEVELS } from "@novogent/api/schemas/models";
import { canThink, modelCount, samePick } from "@novogent/core";
import {
  LEAD_CHOICE,
  type RoutineTarget,
  useModelChoice,
  usePickerOptions,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useState } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { Sheet } from "@/components/bot-page/sheet";
import { HelpersRow, HelpersSheet } from "@/components/model/helpers-model";
import { ModelList, ModelWarnings } from "@/components/model/model-list";
import { ListSkeleton, LoadError } from "@/components/states";

/**
 * What a Bot thinks with: its thinking level and its model, picked from the services this
 * installation has connected. Pinned models sit on top of every list. A model Hermes warns
 * of asks once, with the reasons, before it is used. Connecting a service is not done here. With `routine`,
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
  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={t("models.title")}
        description={t(routine ? "models.routineDescription" : "models.description", {
          name: bot.name,
        })}
      >
        <ModelPicker
          bot={bot}
          routine={routine}
          initialQuery={query ?? ""}
          onDone={() => onOpenChange(false)}
          onHelpers={owner && !routine ? () => setHelpers(true) : undefined}
        />
      </Sheet>
      {helpers ? <HelpersSheet open onOpenChange={setHelpers} bot={bot} /> : null}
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

  if (options.isPending) {
    return <ListSkeleton label={t("models.loading")} rows={4} />;
  }
  // A later read that fails keeps the list already shown.
  const data = options.data;
  if (!data) {
    return (
      <LoadError
        message={t("models.loadError")}
        botId={bot.id}
        onRetry={() => void options.refetch()}
      />
    );
  }

  const current = pinned ? pinned.model : data.current;
  const thinking = pinned ? pinned.thinking : data.thinking;

  return (
    <div className="space-y-6 pt-1">
      {modelCount(data.groups) > 0 && canThink(data.groups, current ?? data.current) ? (
        <section aria-labelledby="model-thinking">
          <h3 id="model-thinking" className="mb-2 px-4 text-footnote font-semibold text-ink-2">
            {t("models.thinking")}
          </h3>
          <div
            role="radiogroup"
            aria-labelledby="model-thinking"
            className="grid grid-cols-4 gap-1 rounded-lg bg-fill-1 p-1"
          >
            {THINKING_LEVELS.map((level) => {
              const on = thinking === level;
              return (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => void think(level)}
                  className={`pressable h-9 rounded-md text-footnote font-medium ${on ? "bg-elevated text-ink shadow-float" : "text-ink-2 hover:text-ink"}`}
                >
                  {t(`models.levels.${level}`)}
                </button>
              );
            })}
          </div>
          <p className="mt-2 px-4 text-footnote text-ink-2">
            {t(`models.hints.${thinking}`, { name: bot.name })}
          </p>
        </section>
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
    </div>
  );
}
