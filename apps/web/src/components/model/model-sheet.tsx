import { THINKING_LEVELS } from "@novogent/api/schemas/models";
import { canThink, modelCount, samePick } from "@novogent/core";
import {
  LEAD_CHOICE,
  type RoutineTarget,
  useFollowModel,
  useModelChoice,
  usePickerOptions,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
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
 * the pick is pinned on that routine's runs, and "the Bot's own" clears the pin. Without, a Bot
 * other than the main one may follow its team or the workspace, the first choice.
 */
export function ModelSheet({
  open,
  onOpenChange,
  bot,
  query,
  routine,
  onChosen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: { id: string; name: string; hue: number };
  /** The search the sheet opens with ("/model sonnet" opens it searching for "sonnet"). */
  query?: string;
  routine?: RoutineTarget;
  /** Called once a model was saved. */
  onChosen?: () => void;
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
          onDone={() => {
            onOpenChange(false);
            onChosen?.();
          }}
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
  const source = useFollowModel(bot, routine === undefined, onDone);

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
  // A follower's model is marked at the choice it came from, so its own row makes it the Bot's own.
  const marked = source?.following ? null : current;
  const lead = pinned
    ? {
        label: t("models.botsOwn", { name: bot.name }),
        selected: pinned.model === null,
        busy: saving === LEAD_CHOICE,
        onPick: () => (pinned.model === null ? onDone() : void choose(null)),
      }
    : source
      ? {
          label: source.label,
          selected: source.following,
          busy: source.busy,
          onPick: () => (source.following ? onDone() : source.follow()),
        }
      : undefined;

  return (
    <div className="space-y-6 pt-1">
      {modelCount(data.groups) > 0 && canThink(data.groups, current ?? data.current) ? (
        <section aria-labelledby="model-thinking">
          <h3 id="model-thinking" className="mb-2 px-1 text-footnote font-medium text-ink-2">
            {t("models.thinking")}
          </h3>
          <Segmented
            legend={t("models.thinking")}
            value={thinking}
            onChange={(level) => void think(level)}
            options={THINKING_LEVELS.map((level) => ({
              value: level,
              label: t(`models.levels.${level}`),
              name: t(`models.levels.${level}`),
            }))}
          />
          <p className="mt-2 px-1 text-footnote text-ink-2">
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
      ) : source?.asking ? (
        <ModelWarnings
          model={source.pick.model}
          warnings={source.asking}
          busy={source.busy}
          onConfirm={() => source.follow(true)}
        />
      ) : null}

      <ModelList
        botId={bot.id}
        options={data}
        current={marked}
        saving={saving}
        initialQuery={initialQuery}
        onPick={(pick) => (samePick(marked, pick) ? onDone() : void choose(pick))}
        lead={lead}
      />
    </div>
  );
}
