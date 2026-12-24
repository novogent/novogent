import type { PendingWrite } from "@novogent/api/schemas/memory";
import { useLearning, useLearningSwitches, usePendingWrite } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

function WriteCard({ botId, name, write }: { botId: string; name: string; write: PendingWrite }) {
  const { t } = useTranslation();
  const { source, when, busy, saving, reply } = usePendingWrite(botId, name, write);
  return (
    <View testID="pending-write" className="gap-1 px-4 py-3">
      <Text size="footnote" tone="ink-2">
        {`${source} · ${when}`}
      </Text>
      {write.summary ? (
        <Text size="subhead" strong>
          {write.summary}
        </Text>
      ) : null}
      {write.text ? (
        <Text size="subhead" tone="ink-2" numberOfLines={6} selectable>
          {write.text}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap gap-2 pt-2">
        <Button
          testID="write-save"
          variant="primary"
          disabled={busy}
          busy={saving}
          onPress={() => reply(true)}
        >
          {t("memory.learning.save")}
        </Button>
        <Button testID="write-skip" disabled={busy} onPress={() => reply(false)}>
          {t("memory.learning.skip")}
        </Button>
      </View>
    </View>
  );
}

/** The memory and skill writes waiting for a person, at the top of the page; nothing while none waits. */
export function PendingWrites({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const pending = useLearning(botId).data?.pending ?? [];
  if (pending.length === 0) return null;
  return (
    <ListGroup title={t("memory.learning.waiting", { count: pending.length, name })}>
      {pending.map((write) => (
        <WriteCard key={`${write.kind}-${write.id}`} botId={botId} name={name} write={write} />
      ))}
    </ListGroup>
  );
}

/** How the Bot learns on its own: Hermes's review after a turn and the two approval gates. */
export function LearningControls({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const learning = useLearningSwitches(botId, name);
  if (!learning) return null;
  return (
    <ListGroup title={t("memory.learning.title")}>
      {learning.keptApart ? (
        <Row
          title={t("memory.learning.keptApart")}
          subtitle={t("memory.learning.keptApartHint", { name })}
        />
      ) : null}
      {learning.switches.map(({ key, label, hint, on, busy, turn }) => (
        <Row
          key={key}
          title={label}
          subtitle={hint}
          trailing={
            <Switch
              testID={`learning-${key}`}
              checked={on}
              label={label}
              busy={busy}
              onCheckedChange={turn}
            />
          }
        />
      ))}
    </ListGroup>
  );
}
