import type { BudgetState } from "@novogent/api/schemas/budget";
import type { FollowedModel, ModelPick, ModelWarning } from "@novogent/api/schemas/models";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { pinKey, prettyModel, samePick } from "../index.ts";
import { useApi } from "./api.ts";
import { LEAD_CHOICE } from "./chat-model.ts";
import type { NameOfBot } from "./decisions.ts";

/** Where a model comes from, in words: a team by its lead's name, or the workspace. */
function useSourceName() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  return (source: FollowedModel): string => {
    const lead = chart.data?.members.find((member) => member.key === source.team);
    if (lead) return t("company.autonomy.teamOf", { name: lead.name });
    return t(source.team ? "models.follow.itsTeam" : "models.follow.workspace");
  };
}

/** The choice above every model: the one the team or the workspace gives. */
const leadLabel = (
  t: ReturnType<typeof useTranslation>["t"],
  name: string,
  pick: ModelPick,
): string => t("models.follow.same", { name, model: prettyModel(pick.model) });

function useModelSource(botId: string, enabled: boolean) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.models.source.queryOptions({ input: { botId } }),
    enabled,
    meta: { ownErrorState: true },
    retry: 1,
  });
}

/** Which model a Bot follows, in a line; null for the main Bot and until it is read. */
export function useModelSourceLine(botId: string): string | null {
  const { t } = useTranslation();
  const nameOf = useSourceName();
  const { data } = useModelSource(botId, true);
  if (!data?.pick) return null;
  if (data.own) return t("models.follow.own");
  return t("models.follow.line", { name: nameOf(data) });
}

/**
 * Having a Bot follow its team or the workspace again. Null for the main Bot, for a routine
 * (`enabled` false) and until it is read. A model Hermes warns of waits in `asking`.
 */
export function useFollowModel(
  bot: { id: string; name: string },
  enabled: boolean,
  onDone: () => void,
) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const nameOf = useSourceName();
  const { data } = useModelSource(bot.id, enabled);
  const [asking, setAsking] = useState<ModelWarning[] | null>(null);
  const follow = useMutation(
    orpc.models.follow.mutationOptions({
      onSuccess: ({ outcome, warnings }) => {
        if (outcome === "confirm") {
          setAsking(warnings);
          return;
        }
        setAsking(null);
        void queryClient.invalidateQueries();
        if (data?.pick)
          tell({
            text: t("models.saved", { name: bot.name, model: prettyModel(data.pick.model) }),
          });
        onDone();
      },
      onError: () => tell({ tone: "error", text: t("models.saveFailed") }),
    }),
  );
  if (!enabled || !data?.pick) return null;
  return {
    pick: data.pick,
    label: leadLabel(t, nameOf(data), data.pick),
    following: data.own === null,
    busy: follow.isPending,
    asking,
    follow: (confirmed = false) => follow.mutate({ botId: bot.id, confirmed }),
  };
}

/** The model of the team `team` leads, for an owner: in words, and what the choice needs. */
export function useTeamModel(team: string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const nameOf = useSourceName();
  const read = useQuery({
    ...orpc.models.team.queryOptions({ input: { team } }),
    meta: { ownErrorState: true },
    retry: 1,
  });
  const { data } = read;
  const inherited = data?.pick ? leadLabel(t, nameOf(data), data.pick) : null;
  return {
    read,
    own: data?.own ?? null,
    inherited,
    /** What the team works with now; null until it is read. */
    label: data?.own ? prettyModel(data.own.model) : inherited,
  };
}

/** Saves a team's model; null has it take the one above it again. Its notice has an undo. */
export function useTeamModelChoice(
  team: string,
  name: string,
  own: ModelPick | null,
  botName: NameOfBot,
  onDone: () => void,
) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<{ pick: ModelPick; warnings: ModelWarning[] } | null>(null);
  const failed = (error: unknown) =>
    tell({
      tone: "error",
      text: t(
        error instanceof ORPCError && error.code === "CONFLICT"
          ? "models.team.nobody"
          : "models.saveFailed",
      ),
    });
  const undo = async () => {
    try {
      await client.models.setTeam({ team, pick: own, confirmed: true });
      tell({ text: t("company.changes.undoneTeamModelToast") });
    } catch (error) {
      failed(error);
    }
    void queryClient.invalidateQueries();
  };
  const save = useMutation(
    orpc.models.setTeam.mutationOptions({
      onSuccess: ({ outcome, warnings, kept }, { pick }) => {
        if (outcome === "confirm") {
          if (pick) setAsking({ pick, warnings });
          return;
        }
        setAsking(null);
        void queryClient.invalidateQueries();
        const saved = pick
          ? t("models.team.saved", { name, model: prettyModel(pick.model) })
          : t("models.team.savedInherit", { name });
        const stayed =
          kept.length > 0
            ? t("models.team.kept", {
                count: kept.length,
                names: joinList(kept.map(botName), i18n.language),
              })
            : null;
        tell({
          text: stayed ? `${saved} ${stayed}` : saved,
          action: { label: t("company.changes.undo"), onPress: () => void undo() },
        });
        onDone();
      },
      onError: failed,
    }),
  );
  const pending = save.isPending ? save.variables.pick : undefined;
  return {
    asking,
    saving: pending === undefined ? null : pending ? pinKey(pending) : LEAD_CHOICE,
    choose: (pick: ModelPick | null, confirmed = false) => {
      if (pick ? samePick(own, pick) : own === null) onDone();
      else save.mutate({ team, pick, confirmed });
    },
  };
}

/** Pausing one team, like a stop at a budget's limit; each press's notice has an undo. */
export function useTeamPause(team: string, name: string, budget: BudgetState | undefined) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const change = useMutation(
    orpc.budget.pauseTeam.mutationOptions({
      onSuccess: (_result, { paused }) => {
        tell({
          text: t(paused ? "company.teamPause.paused" : "company.teamPause.resumed", { name }),
          action: { label: t("company.changes.undo"), onPress: () => set(!paused) },
        });
      },
      onError: () => tell({ tone: "error", text: t("company.teamPause.failed") }),
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      },
    }),
  );
  function set(paused: boolean): void {
    change.mutate({ team, paused });
  }
  return {
    ready: budget !== undefined,
    paused: budget?.pausedTeams.some((row) => row.team === team) ?? false,
    busy: change.isPending,
    set,
  };
}
