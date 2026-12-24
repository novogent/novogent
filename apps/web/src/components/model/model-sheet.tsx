import type { ModelOptions, ModelPick, ModelWarning, Thinking } from "@novogent/api/schemas/models";
import { THINKING_LEVELS } from "@novogent/api/schemas/models";
import { canThink, modelCount, pinKey, prettyModel, samePick } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { useBotRights } from "@/components/bot-page/rights";
import { Sheet } from "@/components/bot-page/sheet";
import { HelpersRow, HelpersSheet } from "@/components/model/helpers-model";
import { ModelList, ModelWarnings } from "@/components/model/model-list";
import { usePickerOptions } from "@/components/model/use-picker-options";
import { ListSkeleton, LoadError } from "@/components/states";
import { changeCached } from "@novogent/core/queries";
import { client, orpc } from "@/utils/orpc";

/** A routine whose runs get their own model and thinking level instead of the Bot's. */
export interface RoutineTarget {
  id: string;
  model: ModelPick | null;
  thinking: Thinking;
}

/** The routine's "same as the Bot" choice while it saves. */
const FOLLOW = "lead";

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
  const queryClient = useQueryClient();
  const options = usePickerOptions(bot.id);
  const [saving, setSaving] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ pick: ModelPick; warnings: ModelWarning[] } | null>(null);
  const [pinned, setPinned] = useState(routine);
  const key = orpc.models.options.queryKey({ input: { botId: bot.id } });

  const update = (change: (data: ModelOptions) => ModelOptions) =>
    queryClient.setQueryData<ModelOptions>(key, (data) => (data ? change(data) : data));

  const changeRoutine = async (change: Partial<Omit<RoutineTarget, "id">>) => {
    if (!pinned) return;
    const before = pinned;
    setPinned({ ...pinned, ...change });
    try {
      await client.routines.update({ botId: bot.id, routineId: pinned.id, ...change });
      void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
      return true;
    } catch {
      setPinned(before);
      toast.error(
        t(change.thinking ? "models.thinkingFailed" : "models.saveFailed", { name: bot.name }),
      );
      return false;
    }
  };

  const choose = async (pick: ModelPick | null, confirmed = false) => {
    if (!pinned && !pick) return;
    setSaving(pick ? pinKey(pick) : FOLLOW);
    if (pinned || !pick) {
      if (await changeRoutine({ model: pick })) onDone();
      setSaving(null);
      return;
    }
    try {
      const { outcome, warnings } = await client.models.set({ botId: bot.id, ...pick, confirmed });
      if (outcome === "confirm") {
        setAsking({ pick, warnings });
        return;
      }
      setAsking(null);
      update((data) => ({ ...data, current: pick }));
      void queryClient.invalidateQueries();
      toast(t("models.saved", { name: bot.name, model: prettyModel(pick.model) }));
      onDone();
    } catch {
      toast.error(t("models.saveFailed"));
    } finally {
      setSaving(null);
    }
  };

  const think = async (thinking: Thinking) => {
    if (pinned) {
      await changeRoutine({ thinking });
      return;
    }
    const before = (
      await changeCached<ModelOptions>(queryClient, key, (data) => ({ ...data, thinking }))
    )?.thinking;
    try {
      await client.models.setThinking({ botId: bot.id, thinking });
      // A read that started before the save would otherwise leave the old level showing.
      void queryClient.invalidateQueries({ queryKey: key });
    } catch {
      if (before) update((data) => ({ ...data, thinking: before }));
      toast.error(t("models.thinkingFailed", { name: bot.name }));
    }
  };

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
                busy: saving === FOLLOW,
                onPick: () => (pinned.model === null ? onDone() : void choose(null)),
              }
            : undefined
        }
      />
    </div>
  );
}
