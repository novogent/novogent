import type {
  ModelInfo,
  ModelOptions,
  ModelPick,
  ModelWarning,
  Thinking,
} from "@novogent/api/schemas/models";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { pinKey, prettyModel, samePick } from "../index.ts";
import { useApi } from "./api.ts";
import { changeCached } from "./change-cached.ts";

/**
 * Hermes answers from its cached model lists at once and refreshes one older than an hour in the
 * background; until then it leaves out the models only a fresh account check lists, such as a
 * ChatGPT plan's newest. Reading again this long after the first answer picks them up.
 */
const FOLLOW_UPS_MS = [1500, 4000];

/**
 * A Bot's model options for a picker while it is open, read again shortly after the first answer
 * so the models Hermes was still confirming join the same list instead of the next opening's.
 */
export function usePickerOptions(botId: string) {
  const { orpc } = useApi();
  const options = useQuery({
    ...orpc.models.options.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    retry: 1,
  });
  const answered = options.data !== undefined;
  const { refetch } = options;
  useEffect(() => {
    if (!answered) return;
    const timers = FOLLOW_UPS_MS.map((ms) =>
      setTimeout(() => void refetch({ cancelRefetch: false }), ms),
    );
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [botId, answered, refetch]);
  return options;
}

/** Hermes trusts a cached model list for an hour; reading it this often keeps it inside that hour. */
const WARM_EVERY_MS = 30 * 60_000;

/**
 * Keeps a Bot's model list fresh in Hermes while a screen that opens its picker is shown, so the
 * picker opens on the full list. The interval pauses while the window is hidden, and a return
 * after it reads again. Nothing renders from this read, so it never re-renders the screen.
 */
export function useWarmPickerOptions(botId: string) {
  const { orpc } = useApi();
  useQuery({
    ...orpc.models.options.queryOptions({ input: { botId } }),
    staleTime: WARM_EVERY_MS,
    refetchInterval: WARM_EVERY_MS,
    meta: { ownErrorState: true },
    retry: false,
  });
}

/** Dollars as the reader's language writes them, to three significant digits ("$0.075", "$15"). */
export function usePriceFormat(): Intl.NumberFormat {
  const { i18n } = useTranslation();
  return useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: "currency",
        currency: "USD",
        maximumSignificantDigits: 3,
      }),
    [i18n.language],
  );
}

/** What a model costs, in words: its price for a million tokens in and out, or that it is free. */
export function useModelPrice() {
  const { t } = useTranslation();
  const money = usePriceFormat();
  return (price: NonNullable<ModelInfo["price"]>) =>
    price.input === 0 && price.output === 0
      ? t("models.free")
      : t("models.price", { input: money.format(price.input), output: money.format(price.output) });
}

/**
 * Pins a model or takes its pin off, at once. Pins belong to the installation, so every Bot's list
 * is read again after it.
 */
export function usePinModel(botId: string, pins: readonly string[]) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const key = orpc.models.options.queryKey({ input: { botId } });
  return async (pick: ModelPick, pinned: boolean): Promise<void> => {
    const k = pinKey(pick);
    const before = (
      await changeCached<ModelOptions>(queryClient, key, (data) => ({
        ...data,
        pins: [...data.pins.filter((p) => p !== k), ...(pinned ? [k] : [])],
      }))
    )?.pins ?? [...pins];
    try {
      const saved = await client.models.pin({ botId, ...pick, pinned });
      queryClient.setQueryData<ModelOptions>(key, (data) =>
        data ? { ...data, pins: saved.pins } : data,
      );
      void queryClient.invalidateQueries({ queryKey: orpc.models.options.key() });
    } catch {
      queryClient.setQueryData<ModelOptions>(key, (data) =>
        data ? { ...data, pins: before } : data,
      );
      tell({
        tone: "error",
        text: t(pinned ? "models.pinFailed" : "models.unpinFailed", {
          model: prettyModel(pick.model),
        }),
      });
    }
  };
}

/** A routine whose runs get their own model and thinking level instead of the Bot's. */
export interface RoutineTarget {
  id: string;
  model: ModelPick | null;
  thinking: Thinking;
}

/** What `saving` holds while the choice above every model saves. */
export const LEAD_CHOICE = "lead";

/**
 * The saves of a Bot's model sheet: its model and its thinking level, or a routine's own. A model
 * Hermes warns of waits in `asking` until `choose` is called again as confirmed. `onDone` runs once
 * a model was saved.
 */
export function useModelChoice(
  bot: { id: string; name: string },
  routine: RoutineTarget | undefined,
  onDone: () => void,
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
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
      tell({
        tone: "error",
        text: t(change.thinking ? "models.thinkingFailed" : "models.saveFailed", {
          name: bot.name,
        }),
      });
      return false;
    }
  };

  const choose = async (pick: ModelPick | null, confirmed = false) => {
    if (!pinned && !pick) return;
    setSaving(pick ? pinKey(pick) : LEAD_CHOICE);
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
      tell({ text: t("models.saved", { name: bot.name, model: prettyModel(pick.model) }) });
      onDone();
    } catch {
      tell({ tone: "error", text: t("models.saveFailed") });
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
      tell({ tone: "error", text: t("models.thinkingFailed", { name: bot.name }) });
    }
  };

  return { pinned, saving, asking, choose, think };
}

/** The model the helpers of a Bot work with; a null `pick` is the Bot's own. */
export function useHelpersModel(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.models.helpers.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
}

/** Saves the model of a Bot's helpers; `onDone` runs once it is saved or was already chosen. */
export function useHelpersChoice(botId: string, current: ModelPick | null, onDone: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const save = useMutation(
    orpc.models.setHelpers.mutationOptions({
      onSuccess: ({ pick }) => {
        queryClient.setQueryData(
          orpc.models.helpers.queryKey({ input: { botId } }),
          (held) => held && { ...held, pick },
        );
        tell({
          text: pick
            ? t("models.helpers.saved", { model: prettyModel(pick.model) })
            : t("models.helpers.savedOwn"),
        });
        onDone();
      },
      onError: () => tell({ tone: "error", text: t("models.saveFailed") }),
    }),
  );
  const pending = save.isPending ? save.variables.pick : undefined;
  return {
    choose: (pick: ModelPick | null) => {
      if (pick ? samePick(current, pick) : current === null) onDone();
      else save.mutate({ botId, pick });
    },
    /** The choice being saved, as a model list marks it. */
    saving: pending === undefined ? null : pending ? pinKey(pending) : LEAD_CHOICE,
  };
}

/** Whether a Bot's helpers go on by themselves after a limit or a restart, and the way to change it. */
export function useHelpersCarryOn(botId: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { data } = useHelpersModel(botId);
  const save = useMutation(
    orpc.models.setHelpersCarryOn.mutationOptions({
      onSuccess: ({ carryOn }) =>
        queryClient.setQueryData(
          orpc.models.helpers.queryKey({ input: { botId } }),
          (held) => held && { ...held, carryOn },
        ),
      onError: () => tell({ tone: "error", text: t("models.saveFailed") }),
    }),
  );
  return {
    on: save.isPending ? save.variables.carryOn : (data?.carryOn ?? false),
    /** Without a budget it can only be turned off. */
    budgeted: data?.budgeted ?? false,
    busy: save.isPending,
    set: (carryOn: boolean) => save.mutate({ botId, carryOn }),
  };
}

/** How hard a Bot thinks in the open chat, whose info reports `thinking`, and the way to change it. */
export function useChatThinking(botId: string, name: string, thinking: Thinking | undefined) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  // Shown at once; the chat's info confirms it when Hermes reports the new effort.
  const [chosen, setChosen] = useState<Thinking | null>(null);
  const choose = (next: Thinking) => {
    setChosen(next);
    client.models.setThinking({ botId, thinking: next }).then(
      () => {
        setChosen(null);
        void queryClient.invalidateQueries({
          queryKey: orpc.models.options.key({ input: { botId } }),
        });
      },
      () => {
        setChosen(null);
        tell({ tone: "error", text: t("models.thinkingFailed", { name }) });
      },
    );
  };
  return { level: chosen ?? thinking ?? "auto", choose };
}
