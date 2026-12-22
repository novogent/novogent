import type { BudgetStanding, RosterRow } from "@novogent/core";
import { fallbackToolTitle, routineKey, toolFamilyKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import {
  buttonVariants,
  IconButton,
  MainActionIcon,
  mainActionClass,
} from "@novogent/ui/components/button";
import { Skeleton } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { AlarmClock, ArrowRight, ArrowUpRight, X } from "lucide-react";
import { useId, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";
import { NeedTag, STATE_DOT } from "@/components/roster/row";
import { useRosterWords } from "@/components/roster/words";
import { useRoutineWords } from "@/components/routines/use-words";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

import { SpendBar, SUMMARY_ID } from "./card";

/**
 * The wide frame's summary of the chosen Bot beside the cards: its face, name, role and section and
 * its state, what it is doing now, its routines, the tool families it has on, and this month's
 * spend against its own budget and as a share of the company's; Chat and Details at the foot. Its
 * close button, and Escape inside it, hand the focus back to the Bot's card through `onClose`.
 * `spend` is undefined while the budgets load and null when they cannot be read.
 */
export function BotSummary({
  row,
  machine,
  section,
  now,
  spend,
  companyCents,
  onClose,
}: {
  row: RosterRow;
  machine: MachineText | undefined;
  section: string | null;
  now: number;
  spend: BudgetStanding | null | undefined;
  companyCents: number | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const role = row.bot.description || (row.bot.isDefault ? t("bots.mainBot") : "");
  const status = [
    t(`botState.${row.face}`),
    row.at !== null && row.face !== "offline" ? words.time(row.at, now) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <aside
      id={SUMMARY_ID}
      data-bot-summary={row.id}
      aria-label={t("bots.summary.label", { name: machine?.botName ?? row.bot.name })}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      // The island scrolls; the summary stays beside the cards, 8 px from its edges.
      className="sticky top-2 my-2 me-2 flex h-[calc(var(--ng-pane-h)-1rem)] w-95 flex-none animate-fade flex-col rounded-2xl bg-elevated"
    >
      <div className="min-h-0 flex-1 space-y-4.5 overflow-y-auto p-5 pb-4.5">
        <div className="flex items-center gap-3.5">
          <BotFace botId={row.id} hue={hueForBot(row.bot)} size={64} state={row.face} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-headline">{row.bot.name}</h2>
            <MachineLabel machine={machine} />
            <MachineStatus machine={machine} />
            {role || section ? (
              <p className="truncate text-footnote text-ink-2 compact:text-subhead">
                {[role, section].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <p className="mt-0.5 flex items-center gap-1.5 text-footnote compact:text-subhead">
              <span
                aria-hidden
                className={cn("size-1.75 flex-none rounded-full", STATE_DOT[row.face])}
              />
              <span className="truncate">{status}</span>
            </p>
          </div>
          <IconButton
            variant="soft"
            size={null}
            label={t("bots.summary.close")}
            onClick={onClose}
            className="size-11 self-start compact:size-10 [&_svg]:size-4.5"
          >
            <X aria-hidden />
          </IconButton>
        </div>
        <NowCard row={row} now={now} />
        {row.can.assign ? <Routines botId={row.id} /> : null}
        {row.can.manage ? <Abilities botId={row.id} /> : null}
        {spend === null ? null : <Month spend={spend} companyCents={companyCents} />}
      </div>
      <div className="flex flex-none gap-2 px-5 pb-5">
        {row.can.message ? (
          <Link
            to="/bots/$botId"
            params={{ botId: row.id }}
            className={cn(mainActionClass, "h-13 flex-1 justify-between ps-5 pe-2 [&>span]:size-9")}
          >
            {t("botPage.chat")}
            <MainActionIcon>
              <ArrowUpRight />
            </MainActionIcon>
          </Link>
        ) : null}
        <Link
          to="/bots/$botId/about"
          params={{ botId: row.id }}
          className={cn(
            buttonVariants({ variant: "secondary", size: null }),
            "h-13 bg-fill-1 px-5 text-subhead hover:bg-fill-2 compact:text-title",
          )}
        >
          {t("bots.summary.details")}
        </Link>
      </div>
    </aside>
  );
}

/**
 * What the Bot is doing now: what its chat waits for behind the lime tag, with a way to answer in
 * For you; its running step in the shimmer; its work elsewhere, a board task with its steps done and
 * their bar; or when it last moved.
 */
function NowCard({ row, now }: { row: RosterRow; now: number }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { groups } = useShell();
  const { chat, work } = row.now;
  const elsewhere = work[0];
  const card = !chat && elsewhere?.kind === "task" ? elsewhere.card : null;
  const steps = card?.progress && card.progress.total > 0 ? card.progress : null;
  const groupName = (id: string | null) => groups.groups.find((group) => group.id === id)?.name;
  const need = chat?.kind === "ask" ? chat.need : null;
  const live =
    chat?.kind === "activity" || (!chat && elsewhere !== undefined && !elsewhere.waiting);
  const line = need
    ? (need.detail ?? words.need(need))
    : chat?.kind === "activity"
      ? words.activity(chat.activity)
      : elsewhere
        ? words.work(elsewhere, groupName(elsewhere.groupId))
        : row.face === "offline"
          ? t("roster.line.unreachable")
          : row.subtitle.kind === "message"
            ? row.subtitle.text
            : t(row.face === "done" ? "roster.now.done" : "roster.now.idle");
  const meta =
    chat?.kind === "ask" && chat.more > 0
      ? t("roster.now.more", { count: chat.more })
      : !chat && elsewhere?.waiting
        ? t("roster.work.waitingThere")
        : steps && card
          ? t("bots.summary.boardSteps", {
              title: card.title,
              done: steps.done,
              count: steps.total,
            })
          : card
            ? t("bots.summary.board", { title: card.title })
            : !chat && !elsewhere && row.at !== null && row.face !== "offline"
              ? words.time(row.at, now)
              : null;

  return (
    <section
      aria-label={t("bots.summary.now")}
      className="flex flex-col gap-1 rounded-xl bg-fill-1 px-4 py-3.5"
    >
      <div className="flex min-h-5.5 items-center gap-2">
        <span className="flex-1 text-caption text-ink-3 compact:text-footnote">
          {t("bots.summary.now")}
        </span>
        {need ? <NeedTag need={need} grows /> : null}
      </div>
      <p
        key={line}
        className={cn(
          "animate-fade text-subhead text-pretty compact:text-title",
          live && "text-shimmer",
        )}
      >
        {line}
      </p>
      {meta ? <p className="text-footnote text-ink-2 compact:text-subhead">{meta}</p> : null}
      {steps ? (
        <span aria-hidden className="mt-2 block h-1 overflow-hidden rounded-full bg-line">
          <span
            className="block h-full rounded-full bg-ink"
            style={{ width: `${Math.min(100, (steps.done / steps.total) * 100)}%` }}
          />
        </span>
      ) : null}
      {need ? (
        <Link
          to="/waiting"
          className="mt-0.5 flex w-fit items-center gap-1 rounded-sm text-footnote font-medium compact:text-subhead"
        >
          {t("bots.summary.reply")}
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      ) : null}
    </section>
  );
}

/** A titled part of the summary, its count or note at the heading's end. */
function Part({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading}>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h3
          id={heading}
          className="font-heading text-body leading-5 font-medium compact:text-title"
        >
          {title}
        </h3>
        {aside !== undefined ? (
          <span className="text-caption text-ink-3 tabular-nums compact:text-footnote">
            {aside}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="py-2 text-footnote text-ink-2 compact:text-subhead">{children}</p>;
}

/** The Bot's routines: each one's name, when it runs and when it runs next. */
function Routines({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const say = useRoutineWords();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const routines = list.data?.routines;
  return (
    <Part title={t("bots.summary.routines")} aside={routines?.length || undefined}>
      {list.isPending ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3.5 w-32" />
        </div>
      ) : !routines ? (
        <Quiet>{t("bots.summary.loadFailed")}</Quiet>
      ) : list.data?.offline.includes(botId) ? (
        <Quiet>{t("routines.tile.offline")}</Quiet>
      ) : routines.length === 0 ? (
        <Quiet>{t("bots.summary.noRoutines")}</Quiet>
      ) : (
        <ul>
          {routines.map((routine) => (
            // The line between two routines starts after the tile, at the words.
            <li
              key={routineKey(routine.botId, routine.id)}
              className="group flex h-13 items-center gap-3"
            >
              <span
                aria-hidden
                className="grid size-8 flex-none place-items-center rounded-lg bg-fill-1"
              >
                <AlarmClock className="size-4" />
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch group-not-first:hairline-t">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-subhead compact:text-body">
                    {say.name(routine)}
                  </span>
                  <span className="truncate text-caption text-ink-3 compact:text-footnote">
                    {say.schedule(routine)}
                  </span>
                </span>
                <span className="flex-none text-caption text-ink-2 tabular-nums compact:text-footnote">
                  {routine.status === "paused" ? t("routines.tile.paused") : say.next(routine)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Part>
  );
}

/** The tool families the Bot has on, by their names in the person's language. */
function Abilities({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const tools = useQuery({
    ...orpc.abilities.tools.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const on = tools.data?.filter((family) => family.on) ?? [];
  return (
    <Part title={t("bots.summary.abilities")}>
      {tools.isPending ? (
        <div className="flex gap-1.5 pt-1.5">
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-7 w-16" />
        </div>
      ) : !tools.data ? (
        <Quiet>{t("bots.summary.loadFailed")}</Quiet>
      ) : on.length === 0 ? (
        <Quiet>{t("bots.summary.noAbilities")}</Quiet>
      ) : (
        <ul className="flex flex-wrap gap-1.5 pt-1.5">
          {on.map((family) => {
            const key = toolFamilyKey(family.name);
            return (
              <li
                key={family.name}
                className="flex h-7 items-center rounded-full bg-fill-1 px-2.75 text-footnote compact:text-subhead"
              >
                {key ? t(`abilities.families.${key}.name`) : fallbackToolTitle(family)}
              </li>
            );
          })}
        </ul>
      )}
    </Part>
  );
}

/**
 * This month's spend in large figures, against the Bot's own budget with its share and bar when it
 * has one, and as a share of what the company spent.
 */
function Month({
  spend,
  companyCents,
}: {
  spend: BudgetStanding | undefined;
  companyCents: number | null;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const percent = spend?.share != null ? Math.round(spend.share * 100) : null;
  const share = spend && companyCents ? Math.round((spend.spentCents / companyCents) * 100) : null;
  return (
    <Part title={t("bots.summary.month")}>
      {!spend ? (
        <Skeleton className="mt-2 h-7 w-24" />
      ) : (
        <>
          <div className="flex items-baseline gap-1.5 pt-0.5">
            <span className="font-heading text-large font-normal tabular-nums">
              {money(spend.spentCents)}
            </span>
            <span className="min-w-0 flex-1 truncate text-footnote text-ink-3 tabular-nums compact:text-subhead">
              {spend.rule ? t("bots.summary.limit", { limit: money(spend.rule.limitCents) }) : null}
            </span>
            {percent !== null ? (
              <span className="flex-none text-footnote text-ink-2 tabular-nums compact:text-subhead">
                {t("bots.summary.percent", { percent })}
              </span>
            ) : null}
          </div>
          <SpendBar spend={spend} className="mt-2.5" />
          {share !== null ? (
            <p className="mt-2 text-caption text-ink-3 compact:text-footnote">
              {t("bots.summary.share", { percent: share })}
            </p>
          ) : null}
        </>
      )}
    </Part>
  );
}
