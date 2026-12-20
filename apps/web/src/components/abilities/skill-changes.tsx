import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { ListGroup, Row } from "@/components/settings/list";
import { useFormat } from "@/components/settings/format";
import { orpc } from "@/utils/orpc";

import { useSkillUndo } from "./use-skill-undo";

/** The newest changes to the Bot's know-how, each with an undo; nothing while there are none. */
export function SkillChanges({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { undo } = useSkillUndo(botId);
  const changes = useQuery({
    ...orpc.abilities.skillChanges.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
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
    <ListGroup title={t("abilities.changes.title")} footer={t("abilities.changes.footer")}>
      {changes.data.map((change) => {
        const title = readableName(change.skill);
        const busy = undo.isPending && undo.variables?.id === change.id;
        return (
          <Row
            key={change.id}
            title={title}
            subtitle={`${t(`abilities.changes.${change.kind}.${change.by}`, { name })} · ${format.day(change.at)} ${format.time(change.at)}`}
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
