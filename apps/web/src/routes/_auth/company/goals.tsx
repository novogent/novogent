import type { GoalView } from "@novogent/api/schemas/goals";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import {
  GoalDetail,
  GoalList,
  GoalSheet,
  ProjectSheet,
  useReadLine,
} from "@/components/company/goals";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/goals")({
  // `?add=true` opens the new-goal sheet, so the Hub's first-goal link lands on it; `?goal=` opens
  // that goal, so a link from a chat lands on the goal it names.
  validateSearch: (search: Record<string, unknown>): { add?: true; goal?: string } => ({
    add: search.add === true || search.add === "true" ? true : undefined,
    goal: typeof search.goal === "string" && search.goal !== "" ? search.goal : undefined,
  }),
  component: GoalsScreen,
});

type Editing =
  | { kind: "goal"; goal: GoalView | null }
  | { kind: "project"; goal: GoalView; project: { id: string; title: string } | null }
  | null;

/**
 * What the company works toward (ADR-024). The goals are a list: each row its share of the target,
 * how it moved and how much of its work is stuck. A row opens the goal: its value against the target
 * with the week's change and recent readings, read by a Bot from the goal's file, then its projects
 * with the work Bots handed each other for them. The wide frame shows the list beside the open goal
 * (the first until another is chosen); a phone shows the list, and the goal as a page of its own.
 * Every person sets goals and projects; each change is in the change log.
 */
function GoalsScreen() {
  const { t } = useTranslation();
  const wide = useWide();
  const readLine = useReadLine();
  const state = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [editing, setEditing] = useState<Editing>(null);
  useEffect(() => {
    if (!search.add) return;
    setEditing({ kind: "goal", goal: null });
    void navigate({ search: ({ goal }) => ({ goal }), replace: true });
  }, [search.add, navigate]);
  const close = (open: boolean) => {
    if (!open) setEditing(null);
  };
  const goals = state.data?.goals ?? [];
  const named = goals.find((goal) => goal.id === search.goal);
  const open = wide ? (named ?? goals[0]) : named;
  const hasWork = goals.some(
    (goal) => goal.work.length > 0 || goal.projects.some((item) => item.work.length > 0),
  );
  const add = () => setEditing({ kind: "goal", goal: null });
  const edit = (goal: GoalView) => setEditing({ kind: "goal", goal });

  const sheets =
    editing?.kind === "goal" ? (
      <GoalSheet
        open
        onOpenChange={close}
        goal={editing.goal}
        onSaved={(id) => {
          if (id !== open?.id) void navigate({ search: { goal: id }, replace: wide });
        }}
      />
    ) : editing?.kind === "project" ? (
      <ProjectSheet open onOpenChange={close} goal={editing.goal} project={editing.project} />
    ) : null;
  const unread =
    state.data && !state.data.boardRead && hasWork ? (
      <Notice role="status" id="goals-board-unread">
        {t("company.goals.boardUnread")}
      </Notice>
    ) : null;

  // A phone opens a goal as its own page, with Back to the list and Edit in its bar.
  if (!wide && open && state.data) {
    return (
      <Page
        title={open.title}
        intro={readLine(open, bots.data ?? [])}
        back={{ to: "/company/goals" }}
        actions={
          <IconButton
            variant="raised"
            label={t("company.goals.sheet.editTitle")}
            data-action="edit-goal"
            onClick={() => edit(open)}
          >
            <Pencil aria-hidden />
          </IconButton>
        }
      >
        {unread}
        <GoalDetail
          goal={open}
          state={state.data}
          bots={bots.data ?? []}
          onEdit={() => edit(open)}
          onProject={(project) => setEditing({ kind: "project", goal: open, project })}
        />
        {sheets}
      </Page>
    );
  }

  return (
    <Page
      title={t("company.goals.title")}
      intro={
        goals.length > 0 && !wide
          ? t("company.goals.summary", { count: goals.length })
          : t("company.goals.intro")
      }
      back={{ to: "/company" }}
      actions={
        goals.length > 0 && !wide ? (
          <IconButton
            variant="primary"
            label={t("company.goals.add")}
            data-action="add-goal"
            onClick={add}
          >
            <Plus aria-hidden strokeWidth={2} />
          </IconButton>
        ) : undefined
      }
      aside={
        goals.length > 0 && wide ? (
          <MainAction data-action="add-goal" icon={<Plus aria-hidden />} onClick={add}>
            {t("company.goals.add")}
          </MainAction>
        ) : undefined
      }
      width={wide ? "wide" : "column"}
    >
      {state.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : state.isError ? (
        <LoadError
          message={t("company.goals.loadError")}
          retry={t("common.retry")}
          onRetry={() => void state.refetch()}
        />
      ) : goals.length === 0 ? (
        <EmptyState
          id="goals-empty"
          action={
            <Button
              variant="primary"
              data-action="add-goal"
              onClick={add}
              icon={<Plus aria-hidden strokeWidth={2} />}
            >
              {t("company.goals.add")}
            </Button>
          }
        >
          {t("company.goals.empty")}
        </EmptyState>
      ) : (
        <>
          {unread}
          {wide && open ? (
            <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-4 min-[1200px]:grid-cols-[20rem_minmax(0,1fr)]">
              <GoalList goals={goals} current={open.id} />
              <GoalDetail
                goal={open}
                state={state.data}
                bots={bots.data ?? []}
                onEdit={() => edit(open)}
                onProject={(project) => setEditing({ kind: "project", goal: open, project })}
              />
            </div>
          ) : (
            <GoalList goals={goals} current={null} />
          )}
        </>
      )}
      {sheets}
    </Page>
  );
}
