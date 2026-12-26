import type { Service } from "@novogent/api/schemas/accounts";
import type { Bot } from "@novogent/api/schemas/bots";
import type { PlanPrice } from "@novogent/api/schemas/plan-prices";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { centsFrom, prettyModel } from "../index.ts";
import { useApi } from "./api.ts";
import { homeOf } from "./bots-home.ts";
import { useAccessStatus } from "./settings.ts";

const quiet = { meta: { ownErrorState: true } } as const;

/** The computers the Bots are on that can be asked now, and every Bot. */
function useReachableHomes(enabled: boolean): { bots: readonly Bot[]; homes: string[] } {
  const { orpc } = useApi();
  const listed = useQuery({ ...orpc.bots.list.queryOptions(), ...quiet, enabled });
  const bots = listed.data ?? [];
  const reachable = bots.filter((bot) => !bot.machine || bot.machine.state === "online");
  return { bots, homes: [...new Set(reachable.map(homeOf))] };
}

/** What "only services that a plan covers" would stop now, in words; null when it stops nothing. */
export function usePlansOnlyEffect(enabled: boolean): string | null {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const { bots, homes } = useReachableHomes(enabled);
  const billed = useQueries({
    queries: homes.map((home) => ({
      ...orpc.accounts.billed.queryOptions({ input: { home } }),
      ...quiet,
      enabled,
    })),
  });
  if (!enabled) return null;
  if (billed.some((answer) => answer.isError)) return t("company.policy.plansOnly.unknown");
  const named = homes.flatMap((home, at) =>
    (billed[at]?.data ?? []).map(({ profile, service, model }) =>
      t("company.policy.plansOnly.bot", {
        name:
          bots.find((bot) => homeOf(bot) === home && bot.profileName === profile)?.name ?? profile,
        model: prettyModel(model),
        service,
      }),
    ),
  );
  return named.length > 0
    ? t("company.policy.plansOnly.stops", {
        count: named.length,
        bots: joinList(named, i18n.language),
      })
    : null;
}

/** A plan with what the owner pays for it each month, or null while nobody said. */
export interface PricedPlan {
  service: string;
  name: string;
  price: PlanPrice | null;
  /** The price in the reader's language. */
  words: string | null;
}

/** A plan costs the same each month; a server of the company's own costs nothing here. */
const isPlan = (service: Service) =>
  service.perCall === false && service.kind !== "server" && service.kind !== "local";

/**
 * The plans Bots use and what each costs a month, for whoever may change budgets. Only an owner sets
 * a price, and sees a plan without one.
 */
export function usePlanPrices(): { plans: PricedPlan[]; canEdit: boolean } {
  const { i18n } = useTranslation();
  const { orpc } = useApi();
  const { may, owner: canEdit } = useAccessStatus();
  const { homes } = useReachableHomes(canEdit);
  const prices = useQuery({
    ...orpc.budget.plans.queryOptions(),
    ...quiet,
    enabled: may("budget"),
  });
  const overviews = useQueries({
    queries: homes.map((home) => ({
      ...orpc.accounts.overview.queryOptions({ input: { home } }),
      ...quiet,
      staleTime: 60_000,
      enabled: canEdit,
    })),
  });
  const lines = new Map<string, PricedPlan>();
  const language = i18n.resolvedLanguage ?? i18n.language;
  for (const price of prices.data ?? []) {
    const money = new Intl.NumberFormat(language, { style: "currency", currency: price.currency });
    const { service, name } = price;
    lines.set(service, { service, name, price, words: money.format(price.amount / 100) });
  }
  if (prices.data)
    for (const { data } of overviews)
      for (const service of data?.services ?? [])
        if (isPlan(service) && !lines.has(service.id))
          lines.set(service.id, {
            service: service.id,
            name: service.name,
            price: null,
            words: null,
          });
  return { plans: [...lines.values()], canEdit };
}

/** Every currency the device knows, by its code and its name in the reader's language. */
function useCurrencies() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return useMemo(() => {
    const names = new Intl.DisplayNames(language, { type: "currency" });
    return Intl.supportedValuesOf("currency").map((code) => ({
      value: code,
      label: code,
      detail: names.of(code) ?? code,
    }));
  }, [language]);
}

/** Setting what a plan costs each month; an empty amount takes the price away. */
export function usePlanPriceForm(plan: PricedPlan, onDone: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [text, setText] = useState(plan.price ? String(plan.price.amount / 100) : "");
  const [currency, setCurrency] = useState(plan.price?.currency ?? "USD");
  const none = text.trim() === "";
  const amount = centsFrom(text) ?? 0;
  const valid = none || amount > 0;
  const write = async (price: Omit<PlanPrice, "service"> | null) => {
    const next = await client.budget.setPlanPrice({ service: plan.service, price });
    queryClient.setQueryData(orpc.budget.plans.queryKey(), next);
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
  const failed = () => tell({ tone: "error", text: t("company.budget.plans.failed") });
  const before = plan.price && {
    name: plan.price.name,
    amount: plan.price.amount,
    currency: plan.price.currency,
  };
  const save = useMutation({
    mutationFn: write,
    onSuccess: () => {
      tell({
        text: t("company.budget.plans.saved", { name: plan.name }),
        action: {
          label: t("company.budget.plans.undo"),
          onPress: () => void write(before).catch(failed),
        },
      });
      onDone();
    },
    onError: failed,
  });
  return {
    text,
    setText,
    currency,
    setCurrency,
    currencies: useCurrencies(),
    error: valid ? null : t("company.budget.plans.invalid"),
    saving: save.isPending,
    save: () => {
      if (valid && !save.isPending)
        save.mutate(none ? null : { name: plan.name, amount, currency });
    },
  };
}
