import type { Routine, RoutineList } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { changeCached } from "@/lib/change-cached";
import { orpc } from "@/utils/orpc";

import { useFailureText } from "./use-words";

/** How often a Bot's routines are read again: soon while one runs, else every half minute. */
export const listRefresh = (data: RoutineList | undefined) =>
  data?.routines.some((routine) => routine.running) ? 5_000 : 30_000;

/**
 * Turning a routine on or off shows at once and rolls back if Hermes refuses; every change reads
 * the routines again, the list of every Bot's routines included.
 */
export function useRoutineToggle() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const mutation = useMutation(orpc.routines.setOn.mutationOptions());

  // The Bot's own list and the list of every Bot's routines both show the routine.
  const patch = async (routine: Routine, status: Routine["status"]) => {
    const keys = [
      orpc.routines.list.queryKey({ input: { botId: routine.botId } }),
      orpc.routines.all.queryKey(),
    ];
    const before = await Promise.all(
      keys.map((key) =>
        changeCached<RoutineList>(queryClient, key, (list) => ({
          ...list,
          routines: list.routines.map((r) =>
            r.id === routine.id && r.botId === routine.botId ? { ...r, status } : r,
          ),
        })),
      ),
    );
    return () => keys.forEach((key, i) => queryClient.setQueryData(key, before[i]));
  };

  return {
    pending: (routine: Routine) =>
      mutation.isPending && mutation.variables?.routineId === routine.id,
    toggle: (routine: Routine, on: boolean) => {
      void patch(routine, on ? "on" : "paused").then((undo) =>
        mutation.mutate(
          { botId: routine.botId, routineId: routine.id, on },
          {
            onError: (error) => {
              undo();
              toast.error(failureText(error, t("routines.toggleFailed")));
            },
            onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
          },
        ),
      );
    },
  };
}
