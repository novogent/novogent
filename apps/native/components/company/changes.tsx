import type { AuditEntry, AuditSubject } from "@novogent/api/schemas/company";
import {
  useApi,
  useChangeText,
  useGoalNumber,
  useRecentChanges,
  useUndoLogged,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { History, ScrollText } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useSettingWords } from "@/components/bot-page/settings/known";
import { PersonMark } from "@/components/marks";
import { useRosterWords } from "@/components/roster/words";
import { go } from "@/lib/go";

import { useMoney } from "./budget";
import { rereadHandedOver } from "./organization";
import { useBotNames } from "./rule-change";

export { useRecentChanges };

/** The words of a change in the log: the sentence that says who changed what, and its values. */
export function useChangeLines() {
  return useChangeText({
    botName: useBotNames(),
    money: useMoney(),
    number: useGoalNumber(),
    setting: useSettingWords().logged,
  });
}

/** Undoes a change of the log by its entry, as the superadmin. */
export function useUndoChange() {
  const { t } = useTranslation();
  const { tell } = useApi();
  return useUndoLogged((queryClient, left) => {
    rereadHandedOver(queryClient);
    tell({
      text: [
        t("company.changes.undoneHandoverToast"),
        left > 0 ? t("company.changes.undoneHandoverLeft", { count: left }) : null,
      ]
        .filter(Boolean)
        .join(" "),
    });
  });
}

/** Who made a change: a person's initial, a Bot's face, or the server's mark. */
function ActorMark({ actor }: { actor: AuditEntry["actor"] }) {
  if (actor.kind === "bot" && actor.id) return <BotFace botId={actor.id} size={32} />;
  if (actor.kind === "person")
    return <PersonMark name={actor.name ?? ""} picture={null} size={32} />;
  return (
    <View className="size-8 items-center justify-center rounded-full bg-fill-2">
      <Icon icon={ScrollText} size={16} tone="ink-2" />
    </View>
  );
}

/**
 * A page's card of its latest changes (the policy's, the chart's): who changed what and when, the
 * latest one with its Undo for the superadmin, and the way to the whole change log. `lead` is a
 * line under the heading, such as how far the latest change reached.
 */
export function RecentChanges({
  id,
  title,
  subjects,
  lead,
}: {
  id: string;
  title: string;
  subjects: readonly AuditSubject[];
  lead?: ReactNode;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const words = useRosterWords();
  const lines = useChangeLines();
  const changes = useRecentChanges(subjects);
  const undo = useUndoChange();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const entries = changes.data?.entries ?? [];
  if (access.data?.superadmin !== true) return null;
  const note = changes.isError
    ? t("company.changes.loadError")
    : changes.data && entries.length === 0
      ? t("company.changes.noneHere")
      : null;

  return (
    <View testID={`recent-changes-${id}`} className="rounded-3xl bg-elevated pt-4 pb-1 shadow-card">
      <View className="gap-1.5 px-4 pb-1.5">
        <Text strong accessibilityRole="header">
          {title}
        </Text>
        {typeof lead === "string" ? (
          <Text size="footnote" tone="ink-2">
            {lead}
          </Text>
        ) : (
          lead
        )}
        {note ? (
          <Text size="footnote" tone="ink-2">
            {note}
          </Text>
        ) : null}
      </View>
      {entries.map((entry, index) => {
        const sentence = lines.title(entry);
        const line = [lines.detail(entry), words.time(entry.at, Date.now())]
          .filter(Boolean)
          .join(" · ");
        return (
          <View
            key={entry.id}
            className="min-h-14 flex-row flex-wrap items-center gap-3 px-4 py-1.5"
          >
            <ActorMark actor={entry.actor} />
            <View accessible className="min-w-32 flex-1">
              <Text size="subhead">{sentence}</Text>
              <Text size="footnote" tone="ink-2">
                {line}
              </Text>
            </View>
            {entry.undone ? (
              <Text size="footnote" tone="ink-2">
                {t("company.changes.undone")}
              </Text>
            ) : index === 0 && entry.undoable ? (
              <Button
                testID="undo-change"
                size="sm"
                accessibilityLabel={`${t("company.changes.undo")} ${sentence}`}
                busy={undo.isPending && undo.variables === entry.id}
                disabled={undo.isPending}
                onPress={() => undo.mutate(entry.id)}
              >
                {t("company.changes.undo")}
              </Button>
            ) : null}
          </View>
        );
      })}
      <Row
        title={t("company.policy.changes")}
        leading={<Icon icon={History} tone="ink-2" />}
        opens
        onPress={() => go("/settings/changes")}
      />
    </View>
  );
}
