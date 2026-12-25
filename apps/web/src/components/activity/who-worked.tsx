import type { WhoWorked as Read, Worked, WorkedDays } from "@novogent/api/schemas/worked";
import type { WorkBar, WorkedLine } from "@novogent/core";
import { useWhoWorked, useWorkedWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import type { CSSProperties } from "react";

import { placeOf } from "@/components/company/work-cost";
import { LinkRow, ListGroup } from "@/components/settings/list";
import { useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

import { StillFace } from "./face";

const TONES = ["cards", "routines", "chats", "busy"] as const;
type Tone = (typeof TONES)[number];
const TONE_OF: Readonly<Record<Worked["kind"], Tone>> = {
  card: "cards",
  routine: "routines",
  chat: "chats",
  topic: "chats",
  group: "chats",
  busy: "busy",
};
/** The data palette's colours, one for each kind of work; what the reader may not open stays grey. */
const COLOUR: Readonly<Record<Tone, string>> = {
  cards: "var(--ng-data-1)",
  routines: "var(--ng-data-3)",
  chats: "var(--ng-data-5)",
  busy: "var(--ng-ink-3)",
};
const colourOf = (work: Pick<Worked, "kind">): CSSProperties =>
  ({ "--work": COLOUR[TONE_OF[work.kind]] }) as CSSProperties;

function Dot({ style }: { style: CSSProperties }) {
  return <span aria-hidden style={style} className="size-2.5 shrink-0 rounded-full bg-(--work)" />;
}

/** One stretch of work with its time; it opens the work where the reader may. */
function Stretch({ line, bot }: { line: WorkedLine; bot?: string }) {
  const words = useWorkedWords();
  const { kind, state } = line;
  const inside = (
    <>
      {bot ? <StillFace botId={line.botId} size={28} /> : <Dot style={colourOf(line)} />}
      <span className="min-w-0 flex-1">
        <span className="block text-subhead text-pretty break-words compact:text-body">
          {words.title(line)}
        </span>
        {bot ? (
          <span className="mt-0.5 flex items-center gap-1.5 text-footnote text-ink-2 compact:text-subhead">
            <Dot style={colourOf(line)} />
            {bot}
          </span>
        ) : null}
      </span>
      <span className="shrink-0 text-footnote text-ink-2 tabular-nums">{words.time(line)}</span>
    </>
  );
  const row = "flex min-h-11 items-center gap-3 rounded-xl px-2.5 py-2";
  return (
    <li data-work={kind}>
      {kind === "busy" || state !== "open" ? (
        <div className={row}>{inside}</div>
      ) : (
        <Link
          {...placeOf({ kind, botId: line.botId, id: line.id })}
          className={cn(row, "transition-colors duration-150 hover:bg-fill-1")}
        >
          {inside}
        </Link>
      )}
    </li>
  );
}

/** The stretches under the day they ended on, the newest first. */
function Days({
  days,
  botName,
}: {
  days: readonly { day: string; work: WorkedLine[] }[];
  botName?: (id: string) => string;
}) {
  const words = useWorkedWords();
  return days.map(({ day, work }) => (
    <section key={day}>
      <h3 className="px-2.5 pt-2 pb-1 text-footnote text-ink-3">
        {words.day(Math.max(...work.map(({ to }) => to)))}
      </h3>
      <ul>
        {work.map((line) => (
          <Stretch
            key={`${line.botId}:${line.key}`}
            line={line}
            {...(botName ? { bot: botName(line.botId) } : {})}
          />
        ))}
      </ul>
    </section>
  ));
}

type Shown = NonNullable<ReturnType<typeof useWhoWorked>["shown"]>;

const shareOf = ({ since, until }: Shown, at: number) => ((at - since) / (until - since)) * 100;

/** Where the period's marks stand, as lines behind the bars or as their words. */
function Marks({ shown, named = false }: { shown: Shown; named?: boolean }) {
  const words = useWorkedWords();
  return shown.marks.map((mark) => (
    <span
      key={mark.at}
      style={{ insetInlineStart: `${shareOf(shown, mark.at)}%` }}
      className={cn(
        "absolute",
        named
          ? "top-0 text-caption whitespace-nowrap text-ink-3 tabular-nums"
          : "inset-y-0 w-px bg-line",
      )}
    >
      {named ? words.mark(mark) : null}
    </span>
  ));
}

/** A bar holds its words from this share of the period on. */
const WORDS_FROM = 8;

function Bar({ bar, shown }: { bar: WorkBar; shown: Shown }) {
  const words = useWorkedWords();
  const start = shareOf(shown, bar.from);
  const width = shareOf(shown, bar.to) - start;
  const title = words.bar(bar);
  return (
    <span
      data-bar={bar.work[0].kind}
      title={`${title} · ${words.time(bar)}`}
      style={{ ...colourOf(bar.work[0]), insetInlineStart: `${start}%`, width: `${width}%` }}
      className="absolute inset-y-0 min-w-1 overflow-hidden rounded-sm bg-(--work)/20 text-caption leading-6 whitespace-nowrap text-ink"
    >
      <span className="absolute inset-y-0 start-0 w-1 bg-(--work)" />
      {width >= WORDS_FROM ? <span className="block truncate ps-2.5 pe-1.5">{title}</span> : null}
    </span>
  );
}

/** One Bot's line of bars, which opens to the same work as a list with its times. */
function BotLine({
  bot: { botId },
  shown,
  waits,
}: {
  bot: Read["bots"][number];
  shown: Shown;
  waits: boolean;
}) {
  const { t } = useTranslation();
  const name = useBotNames()(botId);
  const own = shown.byDay
    .map(({ day, work }) => ({ day, work: work.filter((each) => each.botId === botId) }))
    .filter((each) => each.work.length > 0);
  return (
    <li data-worked={botId} data-waits={waits || undefined}>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-stretch gap-3 rounded-xl py-2.5 ps-2.5 select-none hover:bg-fill-1 [&::-webkit-details-marker]:hidden">
          <span className="flex w-44 shrink-0 items-center gap-2.5">
            <StillFace botId={botId} size={28} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-subhead font-medium">{name}</span>
              {waits ? (
                <span className="mt-0.5 inline-block rounded-full bg-highlight px-2 text-caption text-highlight-ink">
                  {t("activity.worked.waits")}
                </span>
              ) : null}
            </span>
            <ChevronDown
              aria-hidden
              className="size-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
              strokeWidth={2}
            />
          </span>
          <span aria-hidden className="relative flex min-w-0 flex-1 flex-col justify-center gap-1">
            <Marks shown={shown} />
            {(shown.lanes.get(botId) ?? []).map((lane) => (
              <span key={lane[0]?.key} data-lane className="relative h-6">
                {lane.map((bar) => (
                  <Bar key={bar.key} bar={bar} shown={shown} />
                ))}
              </span>
            ))}
          </span>
        </summary>
        <div className="ps-10 pb-2">
          <Days days={own} />
        </div>
      </details>
    </li>
  );
}

/** What the colours stand for, and what "busy" is. */
function Legend({ bots }: { bots: Read["bots"] }) {
  const { t } = useTranslation();
  const used = new Set(bots.flatMap(({ work }) => work.map(({ kind }) => TONE_OF[kind])));
  return (
    <div className="space-y-1.5 px-2.5 text-footnote text-ink-2">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {TONES.filter((tone) => used.has(tone)).map((tone) => (
          <li key={tone} className="flex items-center gap-1.5">
            <Dot style={{ "--work": COLOUR[tone] } as CSSProperties} />
            {t(`activity.worked.kinds.${tone}`)}
          </li>
        ))}
      </ul>
      {used.has("busy") ? <p className="text-pretty">{t("activity.worked.busyNote")}</p> : null}
    </div>
  );
}

/**
 * Who worked when: in the wide frame one line of bars for each Bot, those that wait for the person
 * first; on a phone those Bots, then everything in the order of time.
 */
export function WhoWorked({
  days,
  onDays,
}: {
  days: WorkedDays;
  onDays: (days: WorkedDays) => void;
}) {
  const { t } = useTranslation();
  const wide = useWide();
  const { rows } = useShell().roster;
  const botName = useBotNames();
  const { query, shown, bots, waiting, missing } = useWhoWorked(days, rows, botName);
  const content = () => {
    if (query.isPending) return <ListSkeleton rows={4} />;
    if (!shown)
      return (
        <LoadError message={t("activity.worked.loadFailed")} onRetry={() => void query.refetch()} />
      );
    if (bots.length === 0)
      return <EmptyState id="worked-empty">{t("activity.worked.empty")}</EmptyState>;
    if (!wide)
      return (
        <div className="space-y-3">
          <div className="card px-2 pb-2">
            <Days days={shown.byDay} botName={botName} />
          </div>
          <Legend bots={bots} />
        </div>
      );
    return (
      <div className="space-y-3">
        <div className="card px-2 pt-3 pb-2">
          <div aria-hidden className="flex gap-3 ps-2.5">
            <span className="w-44 shrink-0" />
            <span className="relative h-5 min-w-0 flex-1 overflow-hidden">
              <Marks shown={shown} named />
            </span>
          </div>
          <ul>
            {bots.map((bot) => (
              <BotLine
                key={bot.botId}
                bot={bot}
                shown={shown}
                waits={waiting.includes(bot.botId)}
              />
            ))}
          </ul>
        </div>
        <Legend bots={bots} />
      </div>
    );
  };
  return (
    <div id="who-worked" className="space-y-3">
      <Segmented
        legend={t("activity.worked.period")}
        surface="ground"
        value={days === 7 ? "week" : "day"}
        options={(["day", "week"] as const).map((value) => ({
          value,
          label: t(`activity.worked.${value}`),
          name: t(`activity.worked.${value}`),
        }))}
        onChange={(next) => onDays(next === "week" ? 7 : 1)}
        className="max-w-72"
      />
      {missing ? <Notice role="status">{missing}</Notice> : null}
      {!wide && waiting.length ? (
        <ListGroup title={t("activity.worked.waiting")}>
          {waiting.map((botId) => (
            <LinkRow
              key={botId}
              id={`worked-waits-${botId}`}
              title={botName(botId)}
              to="/bots/$botId"
              params={{ botId }}
            />
          ))}
        </ListGroup>
      ) : null}
      {content()}
    </div>
  );
}
