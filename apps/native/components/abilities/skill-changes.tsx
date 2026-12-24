import { readableName } from "@novogent/core";
import { useFormat, useSkillChanges, useSkillUndo } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";

/** The newest changes to the Bot's know-how, each with an undo; nothing while there are none. */
export function SkillChanges({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { undo } = useSkillUndo(botId);
  const changes = useSkillChanges(botId);

  if (changes.isPending) return null;
  if (changes.isError)
    return (
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="px-1">
        {t("abilities.changes.loadFailed")}
      </Text>
    );
  if (changes.data.length === 0) return null;
  return (
    <ListGroup title={t("abilities.changes.title")} footer={t("abilities.changes.footer")}>
      {changes.data.map((change) => {
        const title = readableName(change.skill);
        return (
          <Row
            key={change.id}
            title={title}
            subtitle={`${t(`abilities.changes.${change.kind}.${change.by}`, { name })} · ${format.day(change.at)} ${format.time(change.at)}`}
            trailing={
              change.undoable ? (
                <Button
                  testID={`undo-${change.skill}`}
                  size="sm"
                  disabled={undo.isPending}
                  busy={undo.isPending && undo.variables?.id === change.id}
                  accessibilityLabel={t("abilities.changes.undoLabel", { title })}
                  onPress={() => undo.mutate(change)}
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
