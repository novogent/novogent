import type { CallChoices, CallSettings } from "@novogent/api/schemas/calls";
import {
  type BotChoices,
  type BotNotifyLevel,
  levelOf,
  type NotificationsOverview,
  type QuietHours,
} from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";

/** Quiet hours a person switches on start here, on their own clock. */
export const DEFAULT_QUIET = { start: 22 * 60, end: 7 * 60 };

/**
 * The person's notification choices from the server (devices, Bot choices for the person and for
 * each device that keeps its own, muted routines, hidden text, quiet hours) and the changes to
 * them; every change reads the choices again. `device` is this device, once it is signed up.
 */
export function useNoteChoices(device?: string) {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({ input: device ? { device } : {} }),
    meta: { ownErrorState: true },
  });
  const after = {
    onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.notifications.key() }),
  };
  const update = useMutation(orpc.notifications.update.mutationOptions(after));
  const setBot = useMutation(orpc.notifications.setBot.mutationOptions(after));
  const setBotDefault = useMutation(orpc.notifications.setBotDefault.mutationOptions(after));
  const setRoutine = useMutation(orpc.notifications.setRoutine.mutationOptions(after));
  const setDevice = useMutation(orpc.notifications.setDevice.mutationOptions(after));
  const remove = useMutation(orpc.notifications.remove.mutationOptions(after));
  const failed =
    update.isError ||
    setBot.isError ||
    setBotDefault.isError ||
    setRoutine.isError ||
    setDevice.isError ||
    remove.isError;
  const pendingDevice = setDevice.isPending ? setDevice.variables : undefined;
  return {
    overview,
    failed,
    hideContent: (hide: boolean) => update.mutate({ hideContent: hide }),
    quietHours: (hours: QuietHours | null) => update.mutate({ quietHours: hours }),
    setBot: (botId: string, level: BotNotifyLevel, on?: string) =>
      setBot.mutate({ botId, level, device: on }),
    setBotDefault: (level: BotNotifyLevel, on?: string) =>
      setBotDefault.mutate({ level, device: on }),
    setRoutine: (botId: string, routineId: string, muted: boolean) =>
      setRoutine.mutate({ botId, routineId, muted }),
    setDevice: (id: string, change: { enabled?: boolean; ownBots?: boolean }) =>
      setDevice.mutate({ device: id, ...change }),
    remove: (id: string) => remove.mutateAsync({ device: id }),
    /**
     * `base` with the Bot change on its way for this scope (the person's, or one device's) laid
     * over it, so a control shows the new value at once.
     */
    shown: (base: BotChoices, on?: string): BotChoices => {
      let out = base;
      const next = setBotDefault.isPending ? setBotDefault.variables : undefined;
      if (next && next.device === on) out = { ...out, default: next.level };
      const bot = setBot.isPending ? setBot.variables : undefined;
      if (bot?.level !== undefined && bot.device === on)
        out = { ...out, bots: { ...out.bots, [bot.botId]: bot.level } };
      return out;
    },
    setCalls: (calls: Partial<CallChoices>) => update.mutate({ calls }),
    setCallBot: (
      botId: string,
      change: { mayCall?: boolean; callsWhenAsked?: boolean; callsOnItsOwn?: boolean },
    ) => setBot.mutate({ botId, ...change }),
    /** `base` with the change to calls on its way laid over it. */
    shownCalls: (base: CallSettings): CallSettings => {
      const change = update.isPending ? update.variables.calls : undefined;
      const bot = setBot.isPending ? setBot.variables : undefined;
      const listed = (ids: string[], on: boolean | undefined) =>
        bot === undefined || on === undefined
          ? ids
          : [...ids.filter((id) => id !== bot.botId), ...(on ? [bot.botId] : [])];
      return {
        ...base,
        ...change,
        offBots: listed(base.offBots, bot?.mayCall === undefined ? undefined : !bot.mayCall),
        notAskedBots: listed(
          base.notAskedBots,
          bot?.callsWhenAsked === undefined ? undefined : !bot.callsWhenAsked,
        ),
        ownBots: listed(base.ownBots, bot?.callsOnItsOwn),
      };
    },
    /** The device change on its way, so its switches show the new value at once. */
    pendingDevice,
    pendingRoutine: setRoutine.isPending ? setRoutine.variables : undefined,
  };
}

export type NoteChoices = ReturnType<typeof useNoteChoices>;

/** The Bots a notification choice is made for. */
export function useNoteBots() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
}

/** How much the person hears from one Bot, and the line that says so on the Bot's own page. */
export function useBotNote(choices: NoteChoices, bot: { id: string; name: string }) {
  const { t } = useTranslation();
  const { data } = choices.overview;
  const level = data ? levelOf(choices.shown(data.bots), bot.id) : "all";
  const line = choices.failed
    ? t("notifications.settings.failed")
    : t(
        level === "off"
          ? "notifications.bot.subtitleOff"
          : level === "needs"
            ? "notifications.bot.subtitleNeeds"
            : "notifications.bot.subtitle",
        { name: bot.name },
      );
  return { level, line, ready: data !== undefined };
}

/** One of the person's devices as its own page shows it, with a change on its way laid over it. */
export function noteDevice(choices: NoteChoices, id: string) {
  const device = choices.overview.data?.devices.find((each) => each.id === id);
  const pending = choices.pendingDevice?.device === id ? choices.pendingDevice : undefined;
  return {
    device,
    enabled: pending?.enabled ?? device?.enabled ?? false,
    own: pending?.ownBots ?? (device ? device.bots !== null : false),
  };
}

/** How a device stands in the list of devices: off, with its own Bot choices, or as the person's. */
export function useDeviceState() {
  const { t } = useTranslation();
  return (device: NotificationsOverview["devices"][number]): string =>
    !device.enabled
      ? t("notifications.settings.deviceOff")
      : device.bots
        ? t("notifications.settings.deviceOwn")
        : t("notifications.settings.deviceFollows");
}

/** The line under the calls: whether Bots ring at all, and what quiet hours hold back. */
export function useCallsNote(calls: CallSettings): string {
  const { t } = useTranslation();
  if (!calls.on) return t("notifications.settings.calls.off");
  return calls.own && calls.ownInQuietHours
    ? t("notifications.settings.calls.onOwnQuiet")
    : t("notifications.settings.calls.on");
}

/**
 * The Bots whose word that the person asked for a call no longer counts. One switched on again
 * stays in the list while the page is open, so its switch does not vanish.
 */
export function useNotAskedBots(calls: CallSettings) {
  const bots = useNoteBots();
  const [seen, setSeen] = useState(calls.notAskedBots);
  const added = calls.notAskedBots.filter((id) => !seen.includes(id));
  if (added.length > 0) setSeen([...seen, ...added]);
  return (bots.data ?? []).filter((bot) => seen.includes(bot.id));
}
