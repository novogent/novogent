import type { CallChoices, CallSettings } from "@novogent/api/schemas/calls";
import type { BotChoices, BotNotifyLevel, QuietHours } from "@novogent/api/schemas/notifications";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { orpc } from "@/utils/orpc";

import { useDeviceNotifications } from "./device";

/**
 * The person's notification choices from the server (devices, Bot choices for the person and for
 * each device that keeps its own, muted routines, hidden text, quiet hours) and the changes to
 * them; every change reads the choices again.
 */
export function useNotificationChoices() {
  const local = useDeviceNotifications();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({
      input: local.device ? { device: local.device } : {},
    }),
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
    local,
    overview,
    failed,
    hideContent: (hide: boolean) => update.mutate({ hideContent: hide }),
    quietHours: (hours: QuietHours | null) => update.mutate({ quietHours: hours }),
    setBot: (botId: string, level: BotNotifyLevel, device?: string) =>
      setBot.mutate({ botId, level, device }),
    setBotDefault: (level: BotNotifyLevel, device?: string) =>
      setBotDefault.mutate({ level, device }),
    setRoutine: (botId: string, routineId: string, muted: boolean) =>
      setRoutine.mutate({ botId, routineId, muted }),
    setDevice: (device: string, change: { enabled?: boolean; ownBots?: boolean }) =>
      setDevice.mutate({ device, ...change }),
    remove: (device: string) => remove.mutateAsync({ device }),
    /**
     * `base` with the Bot change on its way for this scope (the person's, or `device`'s) laid
     * over it, so a control shows the new value at once.
     */
    shown: (base: BotChoices, device?: string): BotChoices => {
      let out = base;
      const next = setBotDefault.isPending ? setBotDefault.variables : undefined;
      if (next && next.device === device) out = { ...out, default: next.level };
      const bot = setBot.isPending ? setBot.variables : undefined;
      if (bot?.level !== undefined && bot.device === device)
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
