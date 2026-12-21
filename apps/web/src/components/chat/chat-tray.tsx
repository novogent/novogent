import type { OrgMember } from "@novogent/api/schemas/organization";
import { botGoals, botTasks, teamOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ListTodo, Target, Users, type LucideIcon } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";

import { useBoardLive } from "@/components/board/live";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

import { LookoutIcon, LookoutPanel, type TrayNote } from "./lookout-note";

/** What the tray can show: the lookout's note on a line of its own, then the chips in order. */
type Part = "note" | "team" | "tasks" | "goals";

const row =
  "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-subhead transition-colors duration-100 hover:bg-fill-3 sm:min-h-9";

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
  const panelId = useId();
  useBoardLive();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const goalsState = useQuery({
    ...orpc.goals.state.queryOptions(),
    meta: { ownErrorState: true },
  });
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const { roster } = useShell();
  const bot = roster.rows.find((row) => row.id === botId)?.bot;
  const unavailable =
    bot && board.data?.offline.some((id) => !bot.machine || bot.machine.id === id);
  const tasks = useMemo(() => (board.data ? botTasks(board.data, botId) : []), [board.data, botId]);
  const goals = useMemo(
    () => (goalsState.data ? botGoals(goalsState.data.goals, botId) : []),
    [goalsState.data, botId],
  );
  const team = useMemo(() => teamOf(chart.data?.members ?? [], botId), [chart.data, botId]);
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

  const chip = (part: Part, Icon: LucideIcon, words: ReactNode) => (
    <button
      key={part}
      type="button"
      data-tray-part={part}
      aria-expanded={shown === part}
      aria-controls={shown === part ? panelId : undefined}
      onClick={() => toggle(part)}
      className="flex min-h-11 flex-none items-center gap-1.5 rounded-lg px-2.5 text-footnote text-ink-2 transition-colors duration-100 hover:bg-fill-3 hover:text-ink aria-expanded:bg-fill-3 aria-expanded:text-ink sm:min-h-9"
    >
      <Icon aria-hidden className="size-4 flex-none text-accent" strokeWidth={1.85} />
      {words}
    </button>
  );

  // A Bot of the team opens its chat; a person is found on the chart.
  const member = (each: OrgMember, note: string | null) => (
    <li key={each.key}>
      {each.kind === "bot" ? (
        <Link
          to="/bots/$botId"
          params={{ botId: each.ref }}
          data-team-member={each.key}
          className={row}
        >
          <MemberWords name={each.name} note={note} />
        </Link>
      ) : (
        <Link to="/company/organization" data-team-member={each.key} className={row}>
          <MemberWords name={each.name} note={note} />
        </Link>
      )}
    </li>
  );

  return (
    // The margin pulls the composer 10 px over the tray (18 px less the dock's 8 px gap), so the tray
    // reads as a tab of the composer; the padding keeps the covered strip empty.
    <div
      data-chat-tray
      className="mx-3 -mb-4.5 flex flex-col gap-1 rounded-t-xl bg-fill-2 px-2 pt-1 pb-2.5"
    >
      {shown === "note" && note && lookout ? (
        <LookoutPanel
          key={note.id}
          id={panelId}
          note={note}
          botName={lookout.botName}
          open={lookout.open}
          explain={lookout.explain}
          answer={lookout.answer}
          ask={lookout.ask}
          turnOff={lookout.turnOff}
        />
      ) : shown === "team" ? (
        <ul id={panelId} className="flex flex-col gap-px pt-1">
          {team.lead ? member(team.lead, t("chat.tray.lead")) : null}
          {team.peers.map((each) => member(each, each.title))}
          {team.lead && team.members.length > 0 ? (
            <li className="px-2.5 pt-2 pb-1 text-caption text-ink-3">{t("chat.tray.ownTeam")}</li>
          ) : null}
          {team.members.map((each) => member(each, each.title))}
          <li>
            <Link
              to="/company/organization"
              className={`${row} text-footnote font-medium text-accent`}
            >
              {t("chat.tray.teamOpen")}
            </Link>
          </li>
        </ul>
      ) : shown === "tasks" ? (
        <ul id={panelId} className="flex flex-col gap-px pt-1">
          {unavailable ? (
            <li className="px-2.5 py-2 text-footnote text-ink-2">{t("board.offline")}</li>
          ) : null}
          {tasks.map((task) => (
            <li key={task.id}>
              <Link
                to="/board/$cardId"
                params={{ cardId: task.id }}
                data-task={task.id}
                className={row}
              >
                <span className="min-w-0 flex-1 truncate text-ink">{task.title}</span>
                <span className="flex-none text-caption text-ink-3">
                  {t(`board.columns.${task.status}`)}
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/board" className={`${row} text-footnote font-medium text-accent`}>
              {t("chat.tasks.board")}
            </Link>
          </li>
        </ul>
      ) : shown === "goals" ? (
        <ul id={panelId} className="flex flex-col gap-px pt-1">
          {goals.map((goal) => (
            <li key={goal.id}>
              <Link
                to="/company/goals"
                search={{ goal: goal.id }}
                data-goal={goal.id}
                className={row}
              >
                <span className="min-w-0 flex-1 truncate text-ink">{goal.title}</span>
                <span className="flex-none text-caption text-ink-3 tabular-nums">
                  {goal.thisWeek
                    ? t("chat.tray.goalValue", {
                        value: number.format(goal.thisWeek.value),
                        target: number.format(goal.target),
                        unit: goal.unit,
                      })
                    : t("chat.tray.goalTarget", {
                        target: number.format(goal.target),
                        unit: goal.unit,
                      })}
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/company/goals" className={`${row} text-footnote font-medium text-accent`}>
              {t("chat.tray.goalsOpen")}
            </Link>
          </li>
        </ul>
      ) : null}
      {note ? (
        <button
          type="button"
          data-tray-part="note"
          data-lookout-tag={note.tag}
          aria-expanded={shown === "note"}
          aria-controls={shown === "note" ? panelId : undefined}
          onClick={() => {
            setSeenNote(note.id);
            toggle("note");
          }}
          className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-start text-footnote text-ink-2 transition-colors duration-100 hover:bg-fill-3 hover:text-ink aria-expanded:bg-fill-3 aria-expanded:text-ink sm:min-h-9"
        >
          <LookoutIcon tag={note.tag} />
          <span className="flex-none font-medium text-ink">{t(`chat.lookout.${note.tag}`)}</span>
          <span className="min-w-0 flex-1 truncate">{note.opened ? note.title : note.learn}</span>
          {seenNote !== note.id && !note.opened ? (
            <span aria-hidden className="size-2 flex-none rounded-full bg-highlight" />
          ) : null}
        </button>
      ) : null}
      <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] empty:hidden">
        {parts.includes("team")
          ? chip(
              "team",
              Users,
              team.lead ? (
                <span className="truncate">
                  <span className="max-sm:sr-only">{t("chat.tray.lead")} </span>
                  <span className="font-medium text-ink">{team.lead.name}</span>
                </span>
              ) : (
                t("chat.tray.leadsTeam", { count: team.members.length })
              ),
            )
          : null}
        {parts.includes("tasks")
          ? chip(
              "tasks",
              ListTodo,
              unavailable
                ? t("board.tasksUnavailable")
                : t("chat.tasks.count", { count: tasks.length }),
            )
          : null}
        {parts.includes("goals")
          ? chip("goals", Target, t("chat.tray.goals", { count: goals.length }))
          : null}
      </div>
    </div>
  );
}

function MemberWords({ name, note }: { name: string; note: string | null }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate text-ink">{name}</span>
      {note ? (
        <span className="max-w-[45%] flex-none truncate text-caption text-ink-3">{note}</span>
      ) : null}
    </>
  );
}
