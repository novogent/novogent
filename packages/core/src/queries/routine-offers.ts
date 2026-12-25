import type { RoutineOffer } from "@novogent/api/schemas/routine-offers";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { useCompanyZone } from "./clock.ts";
import { useFailureText, useRoutineWords } from "./routines.ts";

/** The routines Bots suggested that wait for this person, one Bot's alone with `botId`. */
export function useRoutineOffers(botId?: string): RoutineOffer[] {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.routineOffers.list.queryOptions(),
    meta: { ownErrorState: true },
  });
  const offers = list.data?.offers ?? [];
  return botId === undefined ? offers : offers.filter((offer) => offer.botId === botId);
}

/**
 * One suggested routine: setting it up with one press, or refusing it for good with Undo. `opened`
 * gets the routine once it is there; one that sends is off and runs its trial then.
 */
export function useRoutineOffer(
  offer: RoutineOffer,
  opened: (routine: { botId: string; routineId: string }) => void,
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { schedule } = useRoutineWords();
  const company = useCompanyZone();
  const failureText = useFailureText();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.routineOffers.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
  };
  const failed = (error: unknown) => {
    const over = error instanceof ORPCError && error.code === "NOT_FOUND";
    tell({
      ...(over ? {} : { tone: "error" as const }),
      text: over ? t("readyJobs.offer.over") : failureText(error, t("readyJobs.offer.failed")),
    });
  };
  const setUp = useMutation({
    mutationFn: async () => {
      const { trial, ...routine } = await client.routineOffers.setUp({ id: offer.id });
      // Its page offers the trial again when this one could not start.
      const tried = trial
        ? await client.routines.startTrial(routine).then(
            () => true,
            () => false,
          )
        : null;
      return { routine, tried };
    },
    onSuccess: ({ routine, tried }) => {
      tell({
        ...(tried === false ? { tone: "error" as const } : {}),
        text:
          tried === null
            ? t("readyJobs.offer.done", { name: offer.name })
            : tried
              ? t("routines.trial.created", { name: offer.name })
              : t("routines.trial.startFailed"),
      });
      opened(routine);
    },
    onError: failed,
    onSettled: refresh,
  });
  const takeBack = () =>
    void client.routineOffers
      .decline({ id: offer.id, declined: false })
      .then(refresh)
      .catch(failed);
  const decline = useMutation({
    mutationFn: () => client.routineOffers.decline({ id: offer.id }),
    onSuccess: () =>
      tell({
        text: t("readyJobs.offer.declined"),
        action: { label: t("company.cards.undo"), onPress: takeBack },
      }),
    onError: failed,
    onSettled: refresh,
  });
  return {
    when: schedule({
      schedule: offer.schedule,
      timezone: offer.timezone ?? company,
      nextRunAt: null,
    }),
    busy: setUp.isPending || decline.isPending,
    settingUp: setUp.isPending,
    setUp: () => setUp.mutate(),
    decline: () => decline.mutate(),
  };
}
