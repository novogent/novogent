import { settingValueSchema } from "@novogent/api/schemas/hermes-settings";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

import type { SettingValue } from "./known";

/** Whether Hermes itself, or the rule on the setting, turned the value down. */
export const turnedDown = (error: unknown): error is ORPCError<string, unknown> =>
  error instanceof ORPCError && error.code === "SETTING_REFUSED";

/** Saves one setting of a Bot, says when it starts, and takes it back from the receipt. */
export function useSaveSetting(botId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const reread = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.hermesSettings.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() }),
    ]);
  const fail = (error: unknown) =>
    toast.error(t(turnedDown(error) ? "botSettings.refused" : "botSettings.failed"));
  const undo = async (key: string, value: SettingValue) => {
    try {
      await client.hermesSettings.set({ botId, key, value });
      toast(t("botSettings.undone"));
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
        toast(t("botSettings.saved", { setting: name }), {
          description: t(`botSettings.applies.${result.applies}`),
          action: before.success
            ? { label: t("botSettings.undo"), onClick: () => void undo(key, before.data) }
            : undefined,
        });
      },
    }),
  };
}
