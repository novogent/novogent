import type { SaveKindInput, WorkKind, WorkPlan } from "@novogent/api/schemas/work-plans";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";

/** A step as it is typed: its Bot is empty until one is picked. */
export interface StepDraft {
  key: number;
  name: string;
  botId: string;
  instruction: string;
}

const saveInput = ({ id, title, projectId, steps }: WorkKind): SaveKindInput | null => {
  const known = steps.flatMap(({ name, botId, instruction }) =>
    botId ? [{ name, botId, instruction }] : [],
  );
  return known.length === steps.length ? { id, title, projectId, steps: known } : null;
};

export function useWorkKinds() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.workKinds.list.queryOptions(), meta: { ownErrorState: true } });
}

/** Saves, removes (with Undo) and starts kinds of work; `onStarted` gets the plan that began. */
export function useKindChanges({ onStarted }: { onStarted: (plan: WorkPlan) => void }) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const listKey = orpc.workKinds.list.queryKey();
  const failed = (error: unknown) =>
    tell({
      tone: "error",
      text: t(errorCodeOf(error) === "STEPS_APART" ? "work.kinds.apart" : "work.plan.failed"),
    });
  const save = useMutation({
    mutationFn: (input: SaveKindInput) => client.workKinds.save(input),
    onSuccess: ({ kinds }) => queryClient.setQueryData(listKey, kinds),
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (kind: WorkKind) => client.workKinds.remove({ id: kind.id }),
    onSuccess: (kinds, kind) => {
      queryClient.setQueryData(listKey, kinds);
      const back = saveInput(kind);
      tell({
        text: t("work.kinds.removed", { title: kind.title }),
        ...(back
          ? { action: { label: t("company.cards.undo"), onPress: () => save.mutate(back) } }
          : {}),
      });
    },
    onError: failed,
  });
  const start = useMutation({
    mutationFn: (input: { kindId: string; title: string; body: string }) =>
      client.workKinds.start(input),
    onSuccess: (plan) => {
      void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
      onStarted(plan);
    },
    onError: failed,
  });
  return { save, remove, start };
}
