import type { BudgetStanding, RosterFace, RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Skeleton } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";
import { NeedTag, STATE_DOT } from "@/components/roster/row";
import { useRosterWords } from "@/components/roster/words";

/**
 * Two cards to a row on a phone, three once the cards have 34rem and four from 45rem, measured on
 * the column that holds them, since the summary beside them takes part of the island.
 */
export const CARD_GRID = "grid grid-cols-2 gap-3 @min-[34rem]:grid-cols-3 @min-[45rem]:grid-cols-4";

const arrive = (index: number) => ({ animationDelay: `${Math.min(index, 8) * 40}ms` });

type StateKey = `botState.${Exclude<RosterFace, "waiting">}` | "roster.filter.waiting";

/** A face's state on its card; waiting says only "Waiting", since the pill is narrow. */
const STATE_WORDS: Record<RosterFace, StateKey> = {
  idle: "botState.idle",
  done: "botState.done",
  thinking: "botState.thinking",
  working: "botState.working",
  waiting: "roster.filter.waiting",
  offline: "botState.offline",
};

/**
 * One Bot on the All Bots page: its live face and state, its name and role, and what it spent this
 * month against its own budget. On a phone the card opens the Bot's page; in the wide frame it also
 * says what the Bot is doing, waits for or last said, and pressing it chooses the Bot for the
 * summary beside the cards (`onSelect`), its edge in the ink while chosen. `spend` is undefined
 * while the budgets load and null when they cannot be read.
 */
export function BotCard({
  row,
  machine,
  index,
  now,
  spend,
  selected = false,
  onSelect,
}: {
  row: RosterRow;
  machine: MachineText | undefined;
  index: number;
  now: number;
  spend: BudgetStanding | null | undefined;
  selected?: boolean;
  /** The wide frame's choice; without it the card is a link to the Bot's page. */
  onSelect?: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const wide = onSelect !== undefined;
  const role = row.bot.description || (row.bot.isDefault ? t("bots.mainBot") : "");
  const shape =
    "pressable flex min-w-0 flex-col card p-3.5 hover:bg-elevated-hover min-[900px]:p-4";
  const body = (
    <>
      <span className="flex items-start justify-between gap-1.5">
        <BotFace
          botId={row.id}
          hue={hueForBot(row.bot)}
          size={wide ? 52 : 44}
          state={row.face}
          className="flex-none"
        />
        {/* A Bot with nothing to do says so only to a screen reader: the pill marks what goes on. */}
        <span
          className={
            row.face === "idle"
              ? "sr-only"
              : "inline-flex h-6 min-w-0 items-center gap-1.5 rounded-full bg-fill-1 ps-2 pe-2.25 text-caption font-medium compact:text-footnote"
          }
        >
          <span
            aria-hidden
            className={cn("size-1.75 flex-none rounded-full", STATE_DOT[row.face])}
          />
          <span className="truncate">{t(STATE_WORDS[row.face])}</span>
        </span>
      </span>
      <span className="mt-3 truncate font-heading text-body leading-5 font-medium compact:text-title min-[900px]:mt-3.5">
        {row.bot.name}
      </span>
      <MachineLabel machine={machine} />
      <span className="min-h-4.5 truncate text-footnote text-ink-2 compact:min-h-5 compact:text-subhead">
        {role}
      </span>
      <MachineStatus machine={machine} />
      {wide && !(machine?.status && row.subtitle.kind === "unreachable") ? (
        <LiveLine row={row} now={now} />
      ) : null}
      {spend === null ? null : wide ? (
        <span className="mt-3.5 block pt-3 hairline-t">
          <span className="flex items-baseline gap-1">
            <SpendFigure spend={spend} />
            <span className="min-w-0 flex-1 truncate text-caption text-ink-3 tabular-nums compact:text-footnote">
              {spend?.rule ? t("bots.limit", { limit: money(spend.rule.limitCents) }) : null}
            </span>
            <span className="flex-none text-caption text-ink-3 compact:text-footnote">
              {t("bots.thisMonth")}
            </span>
          </span>
          {spend ? <SpendBar spend={spend} className="mt-2" /> : null}
        </span>
      ) : (
        <span className="mt-2.5 flex items-center gap-2">
          <span className="flex min-w-0 flex-1 items-baseline gap-1">
            <SpendFigure spend={spend} />
            <span className="min-w-0 truncate text-caption text-ink-3">{t("bots.thisMonth")}</span>
          </span>
          {spend ? <SpendBar spend={spend} className="w-9 flex-none" /> : null}
        </span>
      )}
    </>
  );

  return (
    <li className="grid min-w-0 animate-rise" style={arrive(index)}>
      {onSelect ? (
        <button
          type="button"
          data-bot-card={row.id}
          aria-pressed={selected}
          aria-controls={selected ? SUMMARY_ID : undefined}
          onClick={onSelect}
          className={cn(
            shape,
            "text-start ring-ink ring-inset transition-shadow duration-150 motion-reduce:transition-none",
            selected && "ring-2",
          )}
        >
          {body}
        </button>
      ) : (
        <Link
          to="/bots/$botId/about"
          params={{ botId: row.id }}
          data-bot-card={row.id}
          className={shape}
        >
          {body}
        </Link>
      )}
    </li>
  );
}

/** The summary's element id, which the chosen card controls. */
export const SUMMARY_ID = "bot-summary";

/**
 * What the Bot is doing in words that roll with its work: a live step in the shimmer, what it waits
 * for behind its lime tag, or when its chat last moved and what was last said.
 */
function LiveLine({ row, now }: { row: RosterRow; now: number }) {
  const words = useRosterWords();
  const { subtitle } = row;
  const need = subtitle.kind === "ask" ? subtitle.need : null;
  const live = subtitle.kind === "activity" || subtitle.kind === "elsewhere";
  const line = need
    ? (need.detail ?? words.need(need))
    : live || subtitle.kind === "unreachable" || subtitle.kind === "carriesOn"
      ? words.subtitle(subtitle)
      : [
          row.at !== null ? words.time(row.at, now) : null,
          subtitle.kind === "message" ? subtitle.text : null,
        ]
          .filter(Boolean)
          .join(" · ");
  return (
    <span className="mt-2.5 flex h-5.5 min-w-0 items-center gap-1.5">
      {need ? <NeedTag need={need} grows /> : null}
      <span
        key={line}
        className={cn(
          "min-w-0 flex-1 animate-fade truncate text-footnote compact:text-subhead",
          live ? "text-shimmer" : "text-ink-2",
        )}
      >
        {line}
      </span>
    </span>
  );
}

/** This month's spend in the heading face, or its bone while the budgets load. */
function SpendFigure({ spend }: { spend: BudgetStanding | undefined }) {
  const money = useMoney();
  if (!spend) return <Skeleton className="h-4 w-12 self-center" />;
  return (
    <span className="flex-none font-heading text-title font-medium tabular-nums">
      {money(spend.spentCents)}
    </span>
  );
}

/**
 * How much of its own monthly budget the Bot has spent, as a thin bar in the ink that turns amber
 * past the budget's warning share and red at its limit. A Bot without a budget of its own has none.
 */
export function SpendBar({ spend, className }: { spend: BudgetStanding; className?: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  if (!spend.rule || spend.share === null) return null;
  const percent = Math.round(spend.share * 100);
  const tone =
    spend.level === "reached" ? "bg-danger" : spend.level === "near" ? "bg-warning" : "bg-ink";
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, percent)}
      aria-valuetext={`${percent}%`}
      aria-label={t("bots.limitShare", { percent, limit: money(spend.rule.limitCents) })}
      className={cn("block h-1 overflow-hidden rounded-full bg-line", className)}
    >
      <span
        className={cn("block h-full rounded-full", tone)}
        style={{ width: `${Math.min(100, Math.max(percent > 0 ? 4 : 0, percent))}%` }}
      />
    </span>
  );
}

/** The last card: a dashed outline around the lime "+", which makes a new Bot. */
export function NewBotCard({ index, wide }: { index: number; wide: boolean }) {
  const { t } = useTranslation();
  return (
    <li className="grid min-w-0 animate-rise" style={arrive(index)}>
      <Link
        to="/bots/new"
        className={cn(
          "pressable flex min-w-0 flex-col rounded-3xl border-[1.5px] border-dashed border-ink/22 hover:bg-fill-1",
          wide
            ? "min-h-57 items-center justify-center gap-0.5 p-4 text-center"
            : "items-start p-3.5",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "grid flex-none place-items-center rounded-full bg-highlight text-highlight-ink",
            wide ? "mb-3 size-13" : "size-11",
          )}
        >
          <Plus className="size-5" strokeWidth={2} />
        </span>
        <span
          className={cn(
            "font-heading text-body leading-5 font-medium compact:text-title",
            !wide && "mt-3",
          )}
        >
          {t("bots.newBot")}
        </span>
        <span className="text-footnote text-ink-2 compact:text-subhead">
          {t("bots.newBotText")}
        </span>
      </Link>
    </li>
  );
}

/** Bones in the cards' shape while the roster loads. */
export function CardSkeletons({ wide }: { wide: boolean }) {
  return (
    <div aria-hidden className={CARD_GRID}>
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="flex flex-col card p-3.5 min-[900px]:p-4">
          <span className="flex items-start justify-between gap-1.5">
            <Skeleton className={cn("rounded-face", wide ? "size-13" : "size-11")} />
            <Skeleton className="h-6 w-16 bg-fill-1" />
          </span>
          <Skeleton className="mt-4 h-3.5 w-20" />
          <Skeleton className="mt-2 h-2.5 w-24 bg-fill-1" />
          <Skeleton className="mt-4 h-4 w-14" />
        </div>
      ))}
    </div>
  );
}
