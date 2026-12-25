import type { HeldCall } from "@novogent/api/schemas/routine-trials";
import type { Routine } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { readableName, stepLabel, stepFamily } from "../index.ts";
import { useApi } from "./api.ts";
import { useFailureText } from "./routines.ts";

/** A trial under way is read again this often. */
const READ_AGAIN_MS = 4_000;

/** The steps a trial leaves out before the Bot starts, by what the routine has set. */
const LEFT_OUT = [
  ["check", (routine: Routine) => routine.check !== null],
  ["watch", (routine: Routine) => routine.watch !== null],
  ["start", (routine: Routine) => routine.startsWhen !== null],
] as const;

/**
 * A routine's trial: one run that reads as usual and sends and changes nothing. `trial` is null
 * while the routine has none, undefined until that was read.
 */
export function useRoutineTrial(routine: Routine) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const input = { botId: routine.botId, routineId: routine.id };
  const query = orpc.routines.trial.queryOptions({ input });
  const read = useQuery({
    ...query,
    meta: { ownErrorState: true },
    refetchInterval: ({ state }) => (state.data?.status === "running" ? READ_AGAIN_MS : false),
  });
  const reread = () => queryClient.invalidateQueries({ queryKey: query.queryKey });
  const start = useMutation(
    orpc.routines.startTrial.mutationOptions({
      onSuccess: reread,
      onError: (error) =>
        tell({ tone: "error", text: failureText(error, t("routines.trial.startFailed")) }),
    }),
  );
  const end = useMutation(
    orpc.routines.endTrial.mutationOptions({
      onSuccess: () => queryClient.setQueryData(query.queryKey, null),
      onError: () => tell({ tone: "error", text: t("routines.trial.endFailed") }),
    }),
  );
  const trial = read.data;
  const held = trial?.held ?? [];
  const named = (tool: string, args?: HeldCall["args"]) => {
    if (stepFamily(tool) === "other") return readableName(tool);
    const { key, detail } = stepLabel({ tool, args }, "running");
    return detail ? `${t(key)} · ${detail}` : t(key);
  };
  return {
    trial,
    /** The messages it would have sent, whole. */
    sends: held.filter(({ kind }) => kind === "send"),
    /** What else it would have changed, each in a few words. */
    changes: held
      .filter(({ kind }) => kind === "change")
      .map(({ tool, args }) => named(tool, args)),
    /** The steps it could not try, each in a few words. */
    untried: [
      ...LEFT_OUT.filter(([, has]) => has(routine)).map(([key]) =>
        t(`routines.trial.leftOut.${key}`),
      ),
      ...new Set((trial?.untried ?? []).map((tool) => named(tool))),
    ],
    starting: start.isPending,
    start: () => start.mutate(input),
    ending: end.isPending,
    end: () => end.mutate(input),
  };
}
