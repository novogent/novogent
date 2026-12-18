import type { SkillChange } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ListGroup, Row } from "@/components/settings/list";
import { useFormat } from "@/components/settings/format";
import { client, orpc } from "@/utils/orpc";

/** The newest changes to the Bot's know-how, each with an undo; nothing while there are none. */
export function SkillChanges({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const queryClient = useQueryClient();
  const input = { botId };
  const changes = useQuery({
    ...orpc.abilities.skillChanges.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const undo = useMutation({
    mutationFn: (change: SkillChange) => client.abilities.undoSkillChange({ botId, id: change.id }),
    onSuccess: (_result, change) => {
      toast.success(t("abilities.changes.undone", { title: readableName(change.skill) }));
    },
    onError: (_error, change) => {
      toast.error(t("abilities.changes.undoFailed", { title: readableName(change.skill) }));
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: orpc.abilities.skillChanges.queryKey({ input }),
        }),
        queryClient.invalidateQueries({ queryKey: orpc.abilities.skills.queryKey({ input }) }),
      ]),
  });

  if (changes.isPending) return null;
  if (changes.isError) {
    return (
      <p role="status" className="px-4 text-footnote text-ink-2">
        {t("abilities.changes.loadFailed")}
      </p>
    );
  }
  if (changes.data.length === 0) return null;
  return (
    <ListGroup
      title={t("abilities.changes.title")}
      footer={
        changes.data.every((change) => change.undoable)
          ? t("abilities.changes.footer")
          : `${t("abilities.changes.footer")} ${t("abilities.changes.companyFooter")}`
      }
    >
      {changes.data.map((change) => {
        const title = readableName(change.skill);
        const busy = undo.isPending && undo.variables?.id === change.id;
        return (
          <Row
            key={change.id}
            title={title}
            subtitle={`${t(`abilities.changes.${change.kind}.${change.by}`, { name })} · ${format.day(change.at)} ${format.time(change.at)}`}
            detail={change.undoable ? undefined : t("abilities.changes.company")}
            trailing={
              change.undoable ? (
                <Button
                  size="sm"
                  disabled={undo.isPending}
                  aria-busy={busy}
                  aria-label={t("abilities.changes.undoLabel", { title })}
                  data-undo-skill={change.skill}
                  onClick={() => undo.mutate(change)}
                >
                  {t("abilities.changes.undo")}
                </Button>
              ) : undefined
            }
          />
        );
      })}
    </ListGroup>
  );
}
