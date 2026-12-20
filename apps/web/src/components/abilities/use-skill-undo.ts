import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

/** Reads every Bot's know-how again: one piece of it can be several Bots'. */
export const rereadSkills = (queryClient: QueryClient) =>
  Promise.all(
    [
      orpc.abilities.skills.key(),
      orpc.abilities.skill.key(),
      orpc.abilities.skillReaders.key(),
      orpc.abilities.skillChanges.key(),
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );

/** Takes a change to a piece of know-how back, and the notice that offers to. */
export function useSkillUndo(botId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const undo = useMutation({
    mutationFn: ({ id }: { id: string; skill: string }) =>
      client.abilities.undoSkillChange({ botId, id }),
    onSuccess: (_result, { skill }) => {
      toast.success(t("abilities.changes.undone", { title: readableName(skill) }));
    },
    onError: (_error, { skill }) => {
      toast.error(t("abilities.changes.undoFailed", { title: readableName(skill) }));
    },
    onSettled: () => rereadSkills(queryClient),
  });
  const offer = (message: string, skill: string, id: string | null) =>
    toast.success(message, {
      action: id
        ? { label: t("abilities.changes.undo"), onClick: () => undo.mutate({ id, skill }) }
        : undefined,
    });
  return { undo, offer };
}
