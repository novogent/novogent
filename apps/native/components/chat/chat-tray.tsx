import type { OrgMember } from "@novogent/api/schemas/organization";
import { useBoardLive, useBotStanding } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Row } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ListTodo, type LucideIcon, Target, Users } from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";

import { LookoutIcon, LookoutPanel, type TrayNote } from "./lookout-note";

/** What the tray can show: the lookout's note on a line of its own, then the chips in order. */
type Part = "note" | "team" | "tasks" | "goals";

/**
 * A tray behind the composer's top edge with one chip for each thing the chat's Bot stands in: its
 * team in the organization chart (its lead, or the team it leads), its tasks not done, and the
 * goals it works toward. A chip opens its list above the chips and closes it again; nothing shows
 * with no chip. The `main` Bot takes the work nobody keeps, so it shows no team even when it leads.
 * Above the chips stands the lookout's note for the person, until they quote it in the message box.
 */
export function ChatTray({
  botId,
  main,
  lookout,
}: {
  botId: string;
  main: boolean;
  lookout?: TrayNote | undefined;
}) {
  const { t, i18n } = useTranslation();
  useBoardLive();
  const { roster } = useShell();
  const bot = roster.rows.find((row) => row.id === botId)?.bot;
  const { tasks, goals, team, unavailable } = useBotStanding(botId, bot);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const number = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }),
    [language],
  );
  const [open, setOpen] = useState<Part | null>(null);
  // The lime dot marks a note the person has not opened yet.
  const [seenNote, setSeenNote] = useState<string | null>(null);
  const note = lookout?.carrying ? null : (lookout?.note ?? null);

  const parts: Part[] = [
    ...(note ? (["note"] as const) : []),
    ...(!main && (team.lead || team.members.length > 0) ? (["team"] as const) : []),
    ...(tasks.length > 0 || unavailable ? (["tasks"] as const) : []),
    ...(goals.length > 0 ? (["goals"] as const) : []),
  ];
  if (parts.length === 0) return null;
  const shown = open && parts.includes(open) ? open : null;
  const toggle = (part: Part) => setOpen(shown === part ? null : part);

  const chip = (part: Part, icon: LucideIcon, words: string) =>
    parts.includes(part) ? (
      <Pressable
        key={part}
        testID={`tray-${part}`}
        accessibilityState={{ expanded: shown === part }}
        onPress={() => toggle(part)}
        className={`min-h-11 flex-row items-center gap-1.5 rounded-lg px-2.5 ${
          shown === part ? "bg-fill-3" : ""
        }`}
      >
        <Icon icon={icon} size={16} />
        <Text size="footnote" tone="ink-2">
          {words}
        </Text>
      </Pressable>
    ) : null;

  // A Bot of the team opens its chat; a person is found on the chart.
  const member = (each: OrgMember, detail: string | null) => (
    <Row
      key={each.key}
      testID={`team-${each.key}`}
      title={each.name}
      detail={detail ?? undefined}
      onPress={() => go(each.kind === "bot" ? `/bots/${each.ref}` : "/company/organization")}
    />
  );

  const list: Partial<Record<Part, ReactNode>> = {
    team: (
      <>
        {team.lead ? member(team.lead, t("chat.tray.lead")) : null}
        {team.peers.map((each) => member(each, each.title))}
        {team.lead && team.members.length > 0 ? (
          <Text size="caption" tone="ink-2" accessibilityRole="header" className="px-4 pt-2">
            {t("chat.tray.ownTeam")}
          </Text>
        ) : null}
        {team.members.map((each) => member(each, each.title))}
        <Row title={t("chat.tray.teamOpen")} opens onPress={() => go("/company/organization")} />
      </>
    ),
    tasks: (
      <>
        {unavailable ? (
          <Text size="footnote" tone="ink-2" className="px-4 py-2">
            {t("board.offline")}
          </Text>
        ) : null}
        {tasks.map((task) => (
          <Row
            key={task.id}
            testID={`task-${task.id}`}
            title={task.title}
            detail={t(`board.columns.${task.status}`)}
            onPress={() => go(`/board/${task.id}`)}
          />
        ))}
        <Row title={t("chat.tasks.board")} opens onPress={() => go("/board")} />
      </>
    ),
    goals: (
      <>
        {goals.map((goal) => (
          <Row
            key={goal.id}
            testID={`goal-${goal.id}`}
            title={goal.title}
            detail={
              goal.thisWeek
                ? t("chat.tray.goalValue", {
                    value: number.format(goal.thisWeek.value),
                    target: number.format(goal.target),
                    unit: goal.unit,
                  })
                : t("chat.tray.goalTarget", {
                    target: number.format(goal.target),
                    unit: goal.unit,
                  })
            }
            onPress={() => go(`/company/goals?goal=${encodeURIComponent(goal.id)}`)}
          />
        ))}
        <Row title={t("chat.tray.goalsOpen")} opens onPress={() => go("/company/goals")} />
      </>
    ),
  };

  return (
    // The composer stands over the tray's foot, so the tray reads as a tab of it; the padding keeps
    // the covered strip empty.
    <View testID="chat-tray" className="mx-3 -mb-4.5 gap-1 rounded-t-xl bg-fill-2 px-2 pt-1 pb-2.5">
      {shown ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 300, flexGrow: 0 }}>
          {shown === "note" && note && lookout ? (
            <LookoutPanel
              key={note.id}
              note={note}
              botName={lookout.botName}
              open={lookout.open}
              explain={lookout.explain}
              answer={lookout.answer}
              ask={lookout.ask}
              turnOff={lookout.turnOff}
            />
          ) : (
            list[shown]
          )}
        </ScrollView>
      ) : null}
      {note ? (
        <Pressable
          testID="tray-note"
          accessibilityState={{ expanded: shown === "note" }}
          onPress={() => {
            setSeenNote(note.id);
            toggle("note");
          }}
          className={`min-h-11 flex-row items-center gap-1.5 rounded-lg px-2.5 ${
            shown === "note" ? "bg-fill-3" : ""
          }`}
        >
          <LookoutIcon tag={note.tag} />
          <Text size="footnote" tone="ink-2" numberOfLines={1} className="flex-1">
            <Text size="footnote" strong>
              {t(`chat.lookout.${note.tag}`)}
            </Text>
            {` ${note.opened ? note.title : note.learn}`}
          </Text>
          {seenNote !== note.id && !note.opened ? (
            <View className="size-2 rounded-full bg-highlight" />
          ) : null}
        </Pressable>
      ) : null}
      {parts.some((part) => part !== "note") ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 4 }}
        >
          {chip(
            "team",
            Users,
            team.lead
              ? `${t("chat.tray.lead")} ${team.lead.name}`
              : t("chat.tray.leadsTeam", { count: team.members.length }),
          )}
          {chip(
            "tasks",
            ListTodo,
            unavailable
              ? t("board.tasksUnavailable")
              : t("chat.tasks.count", { count: tasks.length }),
          )}
          {chip("goals", Target, t("chat.tray.goals", { count: goals.length }))}
        </ScrollView>
      ) : null}
    </View>
  );
}
