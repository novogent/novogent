import type { GoalView } from "@novogent/api/schemas/goals";
import { useGoals, useReadLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { router, useLocalSearchParams } from "expo-router";
import { Info, Pencil, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { GoalDetail, GoalList, GoalSheet, ProjectSheet } from "@/components/company/goals";
import { useShell } from "@/components/shell/shell-context";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

type Editing =
  | { kind: "goal"; goal: GoalView | null }
  | { kind: "project"; goal: GoalView; project: { id: string; title: string } | null };

/**
 * What the company works toward. The goals are a list: each row its share of the target, how it
 * moved and how much of its work is stuck. A row opens the goal, as a page of its own or beside the
 * list where the screen has room. `?goal=` opens that goal and `?add=true` the new-goal sheet.
 */
export default function GoalsRoute() {
  const { t } = useTranslation();
  const { wide } = useShell();
  const split = useRoomy();
  const readLine = useReadLine();
  const { state, goals, bots, unread: unreadWork } = useGoals();
  const search = useLocalSearchParams<{ goal?: string; add?: string }>();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [shown, setShown] = useState(false);
  // Each opening is a form of its own, while the last one may still be on its way out.
  const [round, setRound] = useState(0);
  const adding = search.add === "true";
  const edit = (next: Editing) => {
    setEditing(next);
    setRound((last) => last + 1);
    setShown(true);
  };
  const close = () => {
    setShown(false);
    if (adding) router.setParams({ add: undefined });
  };
  const sheet: Editing | null = adding && !shown ? { kind: "goal", goal: null } : editing;
  const openSheet = shown || adding;

  const named = goals.find((goal) => goal.id === search.goal);
  const open = split ? (named ?? goals[0]) : named;
  const add = () => edit({ kind: "goal", goal: null });
  const show = (id: string) => {
    if (split) router.setParams({ goal: id });
    else go(`/company/goals?goal=${encodeURIComponent(id)}`);
  };

  const sheets =
    sheet?.kind === "goal" ? (
      <GoalSheet
        key={round}
        open={openSheet}
        onOpenChange={close}
        goal={sheet.goal}
        onSaved={(id) => {
          if (id !== open?.id) show(id);
        }}
      />
    ) : sheet ? (
      <ProjectSheet
        key={round}
        open={openSheet}
        onOpenChange={close}
        goal={sheet.goal}
        project={sheet.project}
      />
    ) : null;
  const unread = unreadWork ? <Notice icon={Info}>{t("company.goals.boardUnread")}</Notice> : null;
  const detail = (goal: GoalView, beside: boolean) =>
    state.data ? (
      <GoalDetail
        key={goal.id}
        goal={goal}
        state={state.data}
        bots={bots}
        named={beside}
        onEdit={() => edit({ kind: "goal", goal })}
        onProject={(project) => edit({ kind: "project", goal, project })}
      />
    ) : null;

  if (!split && open && state.data)
    return (
      <Page
        title={open.title}
        intro={readLine(open, bots)}
        onBack={() => back("/company/goals")}
        actions={
          <IconButton
            testID="edit-goal"
            icon={Pencil}
            variant="raised"
            label={t("company.goals.sheet.editTitle")}
            onPress={() => edit({ kind: "goal", goal: open })}
          />
        }
      >
        {unread}
        {detail(open, false)}
        {sheets}
      </Page>
    );

  return (
    <Page
      title={t("company.goals.title")}
      intro={
        goals.length > 0 && !wide
          ? t("company.goals.summary", { count: goals.length })
          : t("company.goals.intro")
      }
      onBack={() => back("/company")}
      full={split && goals.length > 0}
      actions={
        goals.length > 0 && !wide ? (
          <IconButton
            testID="add-goal"
            icon={Plus}
            variant="primary"
            label={t("company.goals.add")}
            onPress={add}
          />
        ) : undefined
      }
      action={
        goals.length > 0 && wide ? (
          <MainAction testID="add-goal" icon={Plus} onPress={add}>
            {t("company.goals.add")}
          </MainAction>
        ) : undefined
      }
    >
      {state.isPending ? (
        <ListSkeleton rows={3} />
      ) : state.isError ? (
        <LoadError message={t("company.goals.loadError")} onRetry={() => void state.refetch()} />
      ) : goals.length === 0 ? (
        <EmptyState
          title={t("company.goals.empty")}
          action={
            <Button testID="add-goal" variant="primary" icon={Plus} onPress={add}>
              {t("company.goals.add")}
            </Button>
          }
        />
      ) : (
        <>
          {unread}
          {split && open ? (
            <View className="flex-row items-start gap-4">
              <View className="w-80">
                <GoalList goals={goals} current={open.id} onOpen={(goal) => show(goal.id)} />
              </View>
              <View className="flex-1">{detail(open, true)}</View>
            </View>
          ) : (
            <GoalList goals={goals} current={null} />
          )}
        </>
      )}
      {sheets}
    </Page>
  );
}
