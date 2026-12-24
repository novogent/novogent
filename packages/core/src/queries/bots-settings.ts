import {
  type HermesSettingView,
  type SettingValue,
  settingValueSchema,
} from "@novogent/api/schemas/hermes-settings";
import { channelRuleOf } from "@novogent/api/schemas/messaging";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";

import {
  choicesOf,
  fastName,
  KNOWN_KEYS,
  type KnownSetting,
  knownSetting,
  plainValue,
  platformName,
  SETTING_GROUPS,
  typedOf,
  valueOf,
} from "../index.ts";
import { useApi } from "./api.ts";

/** The words of a Bot's settings: their names, and their values as a person reads them. */
export function useSettingWords() {
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    const percent = new Intl.NumberFormat(i18n.language, {
      style: "percent",
      maximumFractionDigits: 0,
    });
    const duration = (seconds: number) => {
      const [unit, size] =
        seconds % 3600 === 0
          ? (["hour", 3600] as const)
          : seconds % 60 === 0
            ? (["minute", 60] as const)
            : (["second", 1] as const);
      return new Intl.NumberFormat(i18n.language, {
        style: "unit",
        unit,
        unitDisplay: "long",
      }).format(seconds / size);
    };
    const words = (setting: KnownSetting, raw: unknown): string => {
      const value = plainValue(setting, raw);
      if (setting.as === "switch")
        return t(value === true ? "botSettings.advanced.on" : "botSettings.advanced.off");
      if (setting.as === "fast") {
        const name = fastName(value);
        return name === null ? String(value) : t(`botSettings.fast.${name}`);
      }
      if ("none" in setting && setting.none === value) return t("botSettings.noLimit");
      if (typeof value !== "number") return String(value);
      if (setting.as === "share") return t("botSettings.full", { percent: percent.format(value) });
      if (setting.as === "seconds") return duration(value);
      return setting.as === "steps"
        ? t("botSettings.steps", { count: value })
        : t("botSettings.helpers", { count: value });
    };
    return {
      words,
      /** A setting of the change log by its key: its name and values here, or null for another. */
      logged: (key: string): { name: string; value: (raw: unknown) => string | null } | null => {
        const setting = knownSetting(key);
        if (setting)
          return {
            name: t(`botSettings.known.${setting.name}`),
            value: (raw) => words(setting, raw),
          };
        const channel = channelRuleOf(key);
        if (!channel) return null;
        return {
          name: `${platformName(channel.platform)}: ${t(`messaging.rules.${channel.rule}`)}`,
          value: (raw) => {
            if (channel.rule === "mention" && typeof raw === "boolean")
              return t(raw ? "messaging.rules.mentioned" : "messaging.rules.always");
            if (channel.rule === "together" && typeof raw === "boolean")
              return t(raw ? "messaging.rules.shared" : "messaging.rules.own");
            if (raw === "pair" || raw === "decline" || raw === "ignore")
              return t(`messaging.rules.stranger.${raw}`);
            return null;
          },
        };
      },
    };
  }, [t, i18n.language]);
}

/** Whether Hermes itself, or the rule on the setting, turned the value down. */
const turnedDown = (error: unknown): error is ORPCError<string, unknown> =>
  error instanceof ORPCError && error.code === "SETTING_REFUSED";

/** A saved setting as its notice says it: what was saved, when it starts and the way back. */
export interface SettingReceipt {
  text: string;
  note: string;
  undo?: { label: string; onPress: () => void } | undefined;
}

/** Saves one setting of a Bot, says when it starts, and takes it back from the receipt. */
export function useSettingSave(botId: string, said: (receipt: SettingReceipt) => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const reread = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.hermesSettings.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() }),
    ]);
  const fail = (error: unknown) =>
    tell({
      tone: "error",
      text: t(turnedDown(error) ? "botSettings.refused" : "botSettings.failed"),
    });
  const undo = async (key: string, value: SettingValue) => {
    try {
      await client.hermesSettings.set({ botId, key, value });
      tell({ text: t("botSettings.undone") });
    } catch (error) {
      fail(error);
    }
    await reread();
  };
  return {
    fail,
    save: useMutation({
      mutationFn: async (change: { key: string; name: string; value: SettingValue }) => {
        const result = await client.hermesSettings.set({
          botId,
          key: change.key,
          value: change.value,
        });
        await reread();
        return result;
      },
      onSuccess: (result, { key, name }) => {
        if (!result.changed) return;
        const before = settingValueSchema.safeParse(result.before);
        said({
          text: t("botSettings.saved", { setting: name }),
          note: t(`botSettings.applies.${result.applies}`),
          undo: before.success
            ? { label: t("botSettings.undo"), onPress: () => void undo(key, before.data) }
            : undefined,
        });
      },
    }),
  };
}

type SettingSave = ReturnType<typeof useSettingSave>;

/** The settings of `SETTING_GROUPS` as this Bot has them. */
export function useKnownSettings(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.hermesSettings.list.queryOptions({ input: { botId, keys: KNOWN_KEYS } }),
    meta: { ownErrorState: true },
  });
}

/** The groups with the settings this Hermes has and no rule holds; a group without any is left out. */
export function shownSettings(settings: readonly HermesSettingView[]) {
  return SETTING_GROUPS.flatMap((group) => {
    const rows = group.settings.flatMap((setting: KnownSetting) => {
      const view = settings.find(({ key }) => key === setting.key);
      return view && !view.held ? [{ setting, view }] : [];
    });
    return rows.length > 0 ? [{ id: group.id, rows }] : [];
  });
}

/** One setting's control: its value, which shows at once and goes back when the save fails. */
export function useKnownSetting(
  { save, fail }: SettingSave,
  setting: KnownSetting,
  view: HermesSettingView,
) {
  const { t } = useTranslation();
  const { words } = useSettingWords();
  const name = t(`botSettings.known.${setting.name}`);
  const value = save.isPending ? save.variables.value : view.value;
  const change = (next: SettingValue) => {
    if (!save.isPending) save.mutate({ key: setting.key, name, value: next }, { onError: fail });
  };
  const now = plainValue(setting, value);
  const values = choicesOf(setting, value);
  return {
    name,
    note: t(`botSettings.known.${setting.name}Note`),
    busy: save.isPending,
    /** The switch's side, for a setting that is on or off. */
    on: now === true,
    change,
    /** Hermes's own default in words, and the way back to it; null while it holds. */
    standard:
      now === plainValue(setting, view.standard)
        ? null
        : {
            text: t("botSettings.standard", { value: words(setting, view.standard) }),
            reset: () => change(view.standard as SettingValue),
          },
    /** The list's options and the chosen one, as the text a list control keeps. */
    options: values.map((each) => ({ value: JSON.stringify(each), label: words(setting, each) })),
    chosen: JSON.stringify(now),
    pick: (next: string) => {
      const picked = values.find((each) => JSON.stringify(each) === next);
      if (picked !== undefined && picked !== now) change(picked as SettingValue);
    },
  };
}

/** The shortest search the server takes, and the longest. */
const MIN_SEARCH = 2;
const MAX_SEARCH = 100;

/** Every other setting of Hermes, found by its words. */
export function useSettingSearch(botId: string) {
  const { orpc } = useApi();
  const [typed, setTyped] = useState("");
  const search = useDeferredValue(typed.trim().slice(0, MAX_SEARCH));
  const asked = search.length >= MIN_SEARCH;
  const list = useQuery({
    ...orpc.hermesSettings.list.queryOptions({ input: { botId, search } }),
    enabled: asked,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const { settings = [], found = 0 } = list.data ?? {};
  return { typed, setTyped, asked, list, settings, found };
}

/** A setting's value at the end of its row, or why it has none there; `plain` is any value's words. */
export function useValueWords() {
  const { t } = useTranslation();
  const plain = (value: unknown): string => {
    if (value === true) return t("botSettings.advanced.on");
    if (value === false) return t("botSettings.advanced.off");
    if (value === null || value === "" || (Array.isArray(value) && value.length === 0))
      return t("botSettings.advanced.empty");
    return Array.isArray(value) ? value.join(", ") : String(value);
  };
  const row = ({ held, value }: HermesSettingView) => {
    switch (held?.by) {
      case "action":
        return t("botSettings.advanced.elsewhere");
      case "guard":
      case "bot":
        return t("botSettings.advanced.locked");
      case "secret":
        return t("botSettings.advanced.secret");
      case "shape":
        return t("botSettings.advanced.parts");
      default:
        return plain(value);
    }
  };
  return { row, plain };
}

/** The form of one setting of the advanced part, as typed text until it is saved. */
export function useSettingForm(
  { save }: SettingSave,
  setting: HermesSettingView,
  onSaved: () => void,
) {
  const { t } = useTranslation();
  const { plain } = useValueWords();
  const [typed, setTyped] = useState(typedOf(setting.value));
  const [wrong, setWrong] = useState(false);
  const store = (value: SettingValue) =>
    save.mutate(
      { key: setting.key, name: setting.description || setting.key, value },
      { onSuccess: onSaved },
    );
  return {
    typed,
    setTyped,
    busy: save.isPending,
    /** The values Hermes takes, with the one in use; null where any text goes. */
    choices: setting.options
      ? [...new Set([typedOf(setting.value), ...setting.options])].map((value) => ({
          value,
          label: value || t("botSettings.advanced.empty"),
        }))
      : null,
    hint:
      setting.type === "list"
        ? t("botSettings.advanced.listHint")
        : setting.type === "any"
          ? t("botSettings.advanced.anyHint")
          : undefined,
    /** The typed text is no value of this setting. */
    error: wrong ? t("botSettings.advanced.notNumber") : null,
    failure: !save.isError
      ? null
      : // Hermes's own words name what it takes; they are English, as the setting's name is.
        turnedDown(save.error)
        ? `${t("botSettings.refused")} ${save.error.message}`
        : t("botSettings.failed"),
    standard: t("botSettings.standard", { value: plain(setting.standard) }),
    submit: () => {
      if (save.isPending) return;
      const value = valueOf(setting, typed);
      setWrong(value === undefined);
      if (value !== undefined) store(value);
    },
    /** Puts Hermes's default back; null while it holds. */
    reset:
      typedOf(setting.value) === typedOf(setting.standard)
        ? null
        : () => store(setting.standard as SettingValue),
  };
}
