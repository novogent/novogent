import type { ListedRun, Routine, RoutineList } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { changeCached } from "@novogent/core/queries";
import { orpc, parting } from "@/utils/orpc";

import { useFailureText } from "./use-words";

/** How often a Bot's routines are read again: soon while one runs, else every half minute. */
export const listRefresh = (data: RoutineList | undefined) =>
  data?.routines.some((routine) => routine.running) ? 5_000 : 30_000;

type RunOf = Pick<ListedRun, "botId" | "routineId">;

/** Stops a routine's run in progress. Hermes ends it at its next check, so it may show a while. */
export function useStopRun() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const mutation = useMutation(
    orpc.routines.stop.mutationOptions({
      onSuccess: ({ stopped }) =>
        toast.success(t(stopped ? "routines.detail.stopped" : "routines.detail.notRunning")),
      onError: (error) => toast.error(failureText(error, t("routines.detail.stopFailed"))),
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
    }),
  );
  return {
    pending: (run: RunOf) =>
      mutation.isPending &&
      mutation.variables?.botId === run.botId &&
      mutation.variables.routineId === run.routineId,
    stop: ({ botId, routineId }: RunOf) => mutation.mutate({ botId, routineId }),
  };
}

/**
 * Turning a routine on or off shows at once and rolls back if Hermes refuses; every change reads
 * the routines again, the list of every Bot's routines included.
 */
export function useRoutineToggle() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const failureText = useFailureText();

  // The Bot's own list and the list of every Bot's routines both show the routine.
  const patch = async (routine: Pick<Routine, "botId" | "id">, status: Routine["status"]) => {
    const keys = [
      orpc.routines.list.queryKey({ input: { botId: routine.botId } }),
      orpc.routines.all.queryKey(),
    ];
    const matches = (r: Routine) => r.id === routine.id && r.botId === routine.botId;
    const before = await Promise.all(
      keys.map((key) =>
        changeCached<RoutineList>(queryClient, key, (list) => ({
          ...list,
          routines: list.routines.map((r) => (matches(r) ? { ...r, status } : r)),
        })),
      ),
    );
    return () =>
      keys.forEach((key, i) => {
        const previous = before[i]?.routines.find(matches);
        if (!previous) return;
        queryClient.setQueryData<RoutineList>(
          key,
          (list) =>
            list && {
              ...list,
              routines: list.routines.map((r) =>
                matches(r) && r.status === status ? { ...r, status: previous.status } : r,
              ),
            },
        );
      });
  };

  const mutation = useMutation(
    orpc.routines.setOn.mutationOptions({
      // Reloading after the switch moves must not cancel the write during Bot verification.
      mutationFn: (input) => parting.routines.setOn(input),
      onMutate: ({ botId, routineId, on }) => patch({ botId, id: routineId }, on ? "on" : "paused"),
      onError: (error, _input, undo) => {
        undo?.();
        toast.error(failureText(error, t("routines.toggleFailed")));
      },
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
    }),
  );
  return {
    pending: (routine: Routine) =>
      mutation.isPending &&
      mutation.variables?.botId === routine.botId &&
      mutation.variables.routineId === routine.id,
    toggle: (routine: Routine, on: boolean) => {
      mutation.mutate({ botId: routine.botId, routineId: routine.id, on });
    },
  };
}
