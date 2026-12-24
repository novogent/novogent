import {
  GROUP_MAX_MEMBERS,
  GROUP_NEWCOMER_READS,
  type GroupSettings,
} from "@novogent/api/schemas/groups";
import type { Audience } from "@novogent/api/schemas/shared";
import { type MemberView, useGroupBots } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup } from "@novogent/ui-native/components/list";
import { LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { CircleAlert } from "lucide-react-native";
import { View } from "react-native";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { useSession } from "@/lib/session";

import { BotCheckRow } from "./bot-check-row";

/**
 * Changes a group's Bots, picked as in a new group: what a Bot that joins gets to read stands
 * before the list, and one that cannot join or leave says why. A saved change offers its undo.
 */
export function MemberEditor({
  members,
  audience,
  settings,
  onBots,
  onSaved,
  onClose,
}: {
  members: readonly MemberView[];
  audience: Audience | null;
  settings: GroupSettings | null;
  onBots: (botIds: string[]) => Promise<void>;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const machines = useBotMachines();
  const { person } = useSession();
  const editor = useGroupBots({
    members,
    audience,
    settings,
    roster,
    machines,
    me: person.id,
    onBots,
    onSaved,
  });
  return (
    <View className="gap-3">
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("groups.sheet.changeBotsHint", { count: GROUP_NEWCOMER_READS })}
      </Text>
      <ListGroup
        title={`${t("groups.sheet.members")} · ${t("groups.picked", {
          count: editor.count,
          max: GROUP_MAX_MEMBERS,
        })}`}
        footer={editor.full ? t("groups.full", { max: GROUP_MAX_MEMBERS }) : undefined}
      >
        {editor.choices.map((choice) => (
          <BotCheckRow
            key={choice.bot.id}
            {...choice}
            busy={editor.busy}
            onToggle={() => editor.toggle(choice.bot)}
          />
        ))}
      </ListGroup>
      {editor.checkFailed ? (
        <LoadError message={t("groups.sheet.checkReadersFailed")} onRetry={editor.checkAgain} />
      ) : null}
      {editor.failure ? (
        <Notice tone="danger" icon={CircleAlert}>
          {editor.failure}
        </Notice>
      ) : editor.shut ? (
        <Notice tone="warning" icon={CircleAlert}>
          {t("groups.sheet.problem.PERSON_NOT_ALLOWED")}
        </Notice>
      ) : null}
      <View className="flex-row flex-wrap justify-end gap-2">
        <Button onPress={onClose} disabled={editor.busy}>
          {t("groups.sheet.cancel")}
        </Button>
        <Button
          testID="group-bots-save"
          variant="primary"
          disabled={!editor.ready}
          busy={editor.busy}
          onPress={() => void editor.save()}
        >
          {editor.action}
        </Button>
      </View>
    </View>
  );
}
