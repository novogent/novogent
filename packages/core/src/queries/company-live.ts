import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";

import { useCompanyTicks } from "../company/ticks.ts";
import {
  followLive,
  useAppTicks,
  useBudgetTicks,
  useCardTicks,
  useDataTicks,
  useDecisionTicks,
  useGoalTicks,
  useOrganizationTicks,
  useRepairTicks,
  useRuleTicks,
  useViewTicks,
} from "../index.ts";
import { useApi, type Api } from "./api.ts";

// Apart from the company screens: the frame calls it on every signed-in route, and a screen's module
// would bring that screen's code with it.

/** Reads every list of decisions again: the pages, the searches and what waits for a person. */
export function refreshDecisionLists(orpc: Api["orpc"], queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: orpc.company.decisions.key() });
  void queryClient.invalidateQueries({ queryKey: orpc.company.waiting.key() });
  void queryClient.invalidateQueries({ queryKey: orpc.company.sendTrust.key() });
}

/**
 * Reads the company's decisions, budgets, goals, organization chart, cards, rules, data, views and apps again
 * whenever the server says one changed, so every open screen shows them current.
 */
export function useCompanyLive(): void {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      followLive(client, (signal, replayed) => {
        if (!replayed && (signal.type === "menu" || signal.type === "open"))
          void queryClient.invalidateQueries({ queryKey: orpc.settings.menu.key() });
        // Any screen may show a Bot this person lost or gained; what no screen shows is forgotten.
        if (!replayed && signal.type === "company" && signal.topic === "access") {
          queryClient.removeQueries({ type: "inactive" });
          void queryClient.invalidateQueries();
        }
      }),
    [client, orpc, queryClient],
  );
  const decisions = useCallback(() => {
    refreshDecisionLists(orpc, queryClient);
    void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
  }, [orpc, queryClient]);
  const budgets = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.budget.limits.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.budget.pleas.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.budget.missed.key() });
  }, [orpc, queryClient]);
  const goals = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.goals.state.key() });
  }, [orpc, queryClient]);
  const organization = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() });
  }, [orpc, queryClient]);
  useDecisionTicks({ client, onChange: decisions });
  useBudgetTicks({ client, onChange: budgets });
  useGoalTicks({ client, onChange: goals });
  useOrganizationTicks({ client, onChange: organization });
  const cards = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.cards.list.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.looks.list.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.routineOffers.list.key() });
    // The server says it only to the person whose own put-off changed.
    void queryClient.invalidateQueries({ queryKey: orpc.putOff.key() });
  }, [orpc, queryClient]);
  useCardTicks({ client, onChange: cards });
  const views = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.views.key() });
  }, [orpc, queryClient]);
  useViewTicks({ client, onChange: views });
  const rules = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
  }, [orpc, queryClient]);
  useRuleTicks({ client, onChange: rules });
  const data = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.data.key() });
  }, [orpc, queryClient]);
  useDataTicks({ client, onChange: data });
  const apps = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.apps.key() });
  }, [orpc, queryClient]);
  useAppTicks({ client, onChange: apps });
  const repairs = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.repairs.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.connections.overview.key() });
  }, [orpc, queryClient]);
  useRepairTicks({ client, onChange: repairs });
  const reminders = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.reminders.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "reminders", onChange: reminders });
  const waits = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.waits.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "waits", onChange: waits });
  const later = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.later.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "later", onChange: later });
  const mail = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.mail.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "mail", onChange: mail });
  const colleagues = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.colleagues.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "colleagues", onChange: colleagues });
  const repeats = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.actions.repeats.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "repeats", onChange: repeats });
  const shares = useCallback(() => {
    // An open card, both lists of shared sentences and the facts they became.
    void queryClient.invalidateQueries({ queryKey: orpc.memory.shareAsk.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.memory.newShares.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.memory.shared.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.memory.facts.key() });
  }, [orpc, queryClient]);
  useCompanyTicks({ client, topic: "shares", onChange: shares });
}
