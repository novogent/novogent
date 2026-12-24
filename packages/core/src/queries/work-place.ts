import type { WorkPlace, WorkPlaceStops, WorkPlaceValue } from "@novogent/api/schemas/work-place";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";

const useRule = () => {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.company.workPlace.queryOptions(),
    meta: { ownErrorState: true },
    // The server puts a lost rule back by itself, and the warning goes with it.
    refetchInterval: ({ state: { data } }) => (data && !data.onHermes ? 10_000 : false),
  }).data;
};

/** What is true of the rule beside the choice; null while Hermes holds just what is set here. */
function exception(rule: WorkPlace) {
  if (rule.value === "one") {
    if (rule.onHermes === null) return "company.policy.ownComputer.unseen";
    if (rule.onHermes) return null;
    return rule.others
      ? "company.policy.ownComputer.missingOthers"
      : "company.policy.ownComputer.missing";
  }
  if (rule.others === "one") return "company.policy.ownComputer.held";
  if (rule.others && rule.value === "people") return "company.policy.ownComputer.heldWorkspace";
  return rule.value === "people" && rule.onHermes === false
    ? "company.policy.ownComputer.offLater"
    : null;
}

/** Whether Bots work only on their own computer; undefined until it is known. */
export function useOnlyOwnComputer(): boolean | undefined {
  const rule = useRule();
  return rule && rule.value === "one";
}

/** What a page says while the rule holds its choices back, or null while the rule is off. */
export function useWorkPlaceNotice(): { warns: boolean; text: string } | null {
  const { t } = useTranslation();
  const rule = useRule();
  const other = rule ? exception(rule) : null;
  if (!other && rule?.value !== "one") return null;
  return { warns: other !== null, text: t(other ?? "company.policy.ownComputer.inForce") };
}

const DONE = {
  people: "company.policy.ownComputer.off",
  workspace: "company.policy.ownComputer.onWorkspace",
  one: "company.policy.ownComputer.on",
} as const;

/**
 * The rule's choice on the policy page. It saves by itself, apart from the page's draft: at once, or
 * for Bots on their own computer only after the preview shows what stops (`looking`). `say` tells
 * how a change went; `warning` is a change that took hold with an exception.
 */
export function useWorkPlaceRule(
  say: (tone: "success" | "warning" | "error", text: string) => void,
) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const [looking, setLooking] = useState(false);
  const rule = useRule();
  const other = rule ? exception(rule) : null;
  const change = useMutation(
    orpc.company.setWorkPlace.mutationOptions({
      onSuccess: ({ rule: next, delivered }, input) => {
        queryClient.setQueryData(orpc.company.workPlace.queryKey(), next);
        void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
        setLooking(false);
        const held = exception(next);
        if (input.value === "people" && input.others)
          say("success", t("company.policy.ownComputer.lifted"));
        else if (delivered && next.value !== "one" && held) say("warning", t(held));
        else if (delivered) say("success", t(DONE[next.value]));
        else say("warning", t("company.policy.ownComputer.offLater"));
      },
      onError: (_error, { value }) => {
        if (value !== "one") say("error", t("company.policy.ownComputer.failed"));
        // The sheet stays open and says why; the owner looks at the new list before trying again.
        else void queryClient.invalidateQueries({ queryKey: orpc.company.workPlaceEffect.key() });
      },
    }),
  );
  return {
    known: rule !== undefined,
    value: rule?.value ?? ("people" as const),
    busy: change.isPending,
    looking,
    setLooking,
    set: (value: WorkPlaceValue) => {
      change.reset();
      if (value === "one") setLooking(true);
      else change.mutate({ value });
    },
    turnOn: (digest: string) => change.mutate({ value: "one", digest }),
    /** Ends another installation's rule on a workspace whose own is off. */
    lift: () => change.mutate({ value: "people", others: true }),
    /** Why the last try to turn it on failed: something `changed` since the preview, or it `failed`. */
    failure:
      change.isPending || !change.error
        ? null
        : errorCodeOf(change.error) === "CONFLICT"
          ? ("changed" as const)
          : ("failed" as const),
    /** That Hermes does not hold what the choice says, and what an owner does next. */
    astray: other
      ? {
          text: t(other),
          others: rule?.value !== "one" && Boolean(rule?.others),
          advice:
            rule?.value === "one"
              ? t(
                  rule.onHermes === null
                    ? "company.policy.ownComputer.unseenAdvice"
                    : "company.policy.ownComputer.missingAdvice",
                )
              : rule?.others && rule.value === "people"
                ? t("company.policy.ownComputer.heldAdvice")
                : null,
          liftable: rule?.value === "people" && Boolean(rule.others),
        }
      : null,
  };
}

/** What stops once Bots work only on their own computer, read fresh each time it is looked at. */
export function useWorkPlaceEffect() {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.company.workPlaceEffect.queryOptions(),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
    meta: { ownErrorState: true },
  });
}

/** One row for each Bot the rule changes, with every reason in it, and what no Bot can use. */
export function useWorkPlaceStops(stops: WorkPlaceStops) {
  const { t, i18n } = useTranslation();
  const bots = new Map<string, { name: string; why: string[] }>();
  const add = ({ botId, name }: { botId: string; name: string }, why: string) => {
    const row = bots.get(botId) ?? { name, why: [] };
    row.why.push(why);
    bots.set(botId, row);
  };
  for (const bot of stops.places)
    add(bot, t("company.policy.ownComputer.place", { place: bot.place }));
  for (const bot of stops.people) add(bot, t("company.policy.ownComputer.person"));
  for (const bot of stops.browsers) add(bot, t("company.policy.ownComputer.browser"));
  for (const bot of stops.paired) {
    add(bot, t("company.policy.ownComputer.paired"));
    if (bot.routines === null || bot.cards === null)
      add(bot, t("company.policy.ownComputer.pairedUnknown"));
    if (bot.routines) add(bot, t("company.policy.ownComputer.routines", { count: bot.routines }));
    if (bot.cards) add(bot, t("company.policy.ownComputer.cards", { count: bot.cards }));
  }
  const names = (list: readonly { name: string }[]) =>
    joinList(
      list.map(({ name }) => name),
      i18n.language,
    );
  return {
    bots: [...bots].map(([id, { name, why }]) => ({ id, name, why: why.join(" ") })),
    nothing: bots.size === 0 && stops.machines.length === 0,
    unguarded: stops.unguarded.length
      ? t("company.policy.ownComputer.unguarded", { names: names(stops.unguarded) })
      : null,
    unchecked: stops.unchecked.length
      ? t("company.policy.ownComputer.unchecked", { names: names(stops.unchecked) })
      : null,
  };
}
