import type { Platform, PlatformField } from "@novogent/api/schemas/messaging";
import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { channelIssue } from "../messaging/index.ts";
import { useApi } from "./api.ts";

/** Turns a platform that has its settings on or off for a Bot. */
export function usePlatformSwitch(botId: string, platform: Platform, canManage: boolean) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const on = platform.state !== "off";
  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      const result = await client.messaging.savePlatform({
        botId,
        platform: platform.id,
        enabled: next,
      });
      if (!result.ok) {
        tell({ tone: "error", text: result.message });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
      tell({
        text: t(next ? "messaging.platform.turnedOn" : "messaging.platform.turnedOff", {
          platform: platform.name,
        }),
      });
    } catch (error) {
      tell({ tone: "error", text: t(channelIssue(error) ?? "messaging.platform.switchFailed") });
    } finally {
      setBusy(false);
    }
  };
  return {
    on,
    busy,
    switchable: canManage && !platform.shared && (on || platform.configured),
    toggle: (next: boolean) => void toggle(next),
  };
}

/** What the fields hold while the owner edits them. */
interface Draft {
  values: Record<string, string>;
  cleared: ReadonlySet<string>;
}

const startDraft = (fields: readonly PlatformField[]): Draft => ({
  values: Object.fromEntries(
    fields.filter((field) => field.list).map((field) => [field.key, field.value ?? ""]),
  ),
  cleared: new Set(),
});

/** The change Hermes gets: typed values, emptied lists and removed settings. */
function changeOf(fields: readonly PlatformField[], draft: Draft) {
  const values: Record<string, string> = {};
  const clear: string[] = [];
  for (const field of fields) {
    const typed = draft.values[field.key]?.trim() ?? "";
    if (field.list) {
      if (typed === (field.value ?? "").trim()) continue;
      if (typed) values[field.key] = typed;
      else if (field.set) clear.push(field.key);
    } else if (draft.cleared.has(field.key)) {
      clear.push(field.key);
    } else if (typed) {
      values[field.key] = typed;
    }
  }
  return { values, clear };
}

/** A settings form starts over whenever Hermes's saved settings change under it. */
export const platformFieldsKey = (platform: Platform): string =>
  platform.fields.map((field) => `${field.key}:${field.set}:${field.value ?? ""}`).join("|");

/**
 * The settings Hermes declares for a platform, as a form edits them. `onRestart` runs when the
 * saved change waits for a restart of Hermes's messaging.
 */
export function usePlatformSettings(botId: string, platform: Platform, onRestart: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { fields } = platform;
  const [draft, setDraft] = useState(() => startDraft(fields));
  const [refused, setRefused] = useState<{
    field: string | null;
    message: string;
    /** The words are Hermes's own, in English. */
    byHermes: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const first = platform.state === "off" && !platform.configured;
  const change = changeOf(fields, draft);
  const dirty = Object.keys(change.values).length > 0 || change.clear.length > 0;
  const missing = fields.some(
    (field) =>
      field.required &&
      !draft.values[field.key]?.trim() &&
      (!field.set || draft.cleared.has(field.key)),
  );
  const ready = !busy && dirty && !missing;

  const save = async () => {
    setBusy(true);
    setRefused(null);
    try {
      const result = await client.messaging.savePlatform({
        botId,
        platform: platform.id,
        enabled: first ? true : undefined,
        ...change,
      });
      if (!result.ok) {
        setRefused({ field: result.field, message: result.message, byHermes: true });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
      tell({ text: t("messaging.platform.saved", { platform: platform.name }) });
      if (result.restart === "needed") onRestart();
    } catch (error) {
      setRefused({
        field: null,
        message: t(channelIssue(error, true) ?? "messaging.platform.failed"),
        byHermes: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const fieldOf = (field: PlatformField) => ({
    field,
    value: draft.values[field.key] ?? "",
    cleared: draft.cleared.has(field.key),
    error: refused?.field === field.key ? refused.message : null,
    onChange: (value: string) =>
      setDraft((all) => ({ ...all, values: { ...all.values, [field.key]: value } })),
    onClear: (clear: boolean) =>
      setDraft((all) => {
        const cleared = new Set(all.cleared);
        if (clear) cleared.add(field.key);
        else cleared.delete(field.key);
        return { values: { ...all.values, [field.key]: "" }, cleared };
      }),
  });
  const advanced = fields.filter((field) => field.advanced);
  return {
    basic: fields.filter((field) => !field.advanced).map(fieldOf),
    advanced: advanced.map(fieldOf),
    /** Hermes refused one of the settings that stand folded. */
    advancedRefused: advanced.some((field) => field.key === refused?.field),
    /** A refusal that concerns no field of the form. */
    formError:
      refused && !fields.some((field) => field.key === refused.field)
        ? { message: refused.message, byHermes: refused.byHermes }
        : null,
    busy,
    ready,
    submitLabel: busy
      ? t("messaging.platform.saving")
      : first
        ? t("messaging.platform.connect", { platform: platform.name })
        : t("messaging.platform.save"),
    save: () => {
      if (ready) void save();
    },
  };
}
