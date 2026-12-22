import { keptBy, type AskNeed, type RosterFace, type RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useState, type Ref } from "react";

import { FacePeek } from "./face-peek";
import { MachineLabel, MachineStatus, useRosterMachine } from "./machines";
import { RowMenu } from "./row-menu";
import { useLongPress } from "./use-long-press";
import { useRosterWords } from "./words";

export type Density = "roomy" | "compact";

/**
 * The leading art's side and the link's insets, shared by every roster row (a Bot's face, a group's
 * stacked faces), so names, times and lines start on one vertical edge down the list. A roomy row
 * is 64 px with its words 16 px from the card's edges; a compact row is 60 px.
 */
export const ROW_ART = { roomy: 44, compact: 40 } as const;
export const ROW_LINK = {
  roomy: "gap-3 rounded-2xl px-3 focus-visible:-outline-offset-2",
  compact: "gap-3 rounded-2xl px-3 py-2.5 focus-visible:-outline-offset-2",
} as const;
/** The column of a row's two lines, and its name in the heading face: 16 px, 15 px in the sidebar. */
export const ROW_TEXT = { roomy: "gap-0.75", compact: "gap-0.5" } as const;
export const ROW_NAME = {
  roomy: "min-w-0 truncate font-heading font-medium text-body leading-5",
  compact: "min-w-0 truncate font-heading font-medium text-body compact:text-title leading-5",
} as const;
/** When the chat last moved, at the end of the first line: 12 px at either density. */
export const ROW_TIME = {
  roomy: "flex-none text-caption text-ink-3 tabular-nums",
  compact: "flex-none text-caption text-ink-3 tabular-nums compact:text-footnote",
} as const;
/** The second line, 22 px high, and its words: 13 px at either density. */
export const ROW_LINE = "flex h-5.5 min-w-0 items-center gap-1.5";
export const ROW_LINE_TEXT = {
  roomy: "min-w-0 flex-1 animate-fade truncate text-footnote",
  compact: "min-w-0 flex-1 animate-fade truncate text-footnote compact:text-subhead",
} as const;

/** The lime tag a waiting row leads its line with, by what the Bot waits for. */
const TAG: Record<AskNeed["kind"], "approval" | "question" | "permission"> = {
  approval: "approval",
  question: "question",
  secret: "permission",
  password: "permission",
  code: "permission",
  login: "permission",
};

/** What a Bot's ask is, by its tag: a value only the person has is permission. */
export function needKind(need: AskNeed): (typeof TAG)[AskNeed["kind"]] {
  return TAG[need.kind];
}

/** The lime tag naming what a Bot waits for; `grows` takes the wide density's larger words. */
export function NeedTag({ need, grows = false }: { need: AskNeed; grows?: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      data-need={TAG[need.kind]}
      className={cn(
        "inline-flex h-5.5 flex-none items-center rounded-full bg-highlight px-2 text-caption font-medium text-highlight-ink",
        grows && "compact:text-footnote",
      )}
    >
      {t(`roster.tag.${TAG[need.kind]}`)}
    </span>
  );
}

/** The Bot's topics as its row offers them: how many, how many are at work, and the list they open. */
export interface RowTopicsChip {
  count: number;
  running: number;
  open: boolean;
  /** The id of the list, for the button that opens it. */
  listId: string;
  onToggle: () => void;
}

/**
 * One Bot on the roster: its live face with a dot while it works or waits, its name, when its chat
 * last moved, and a line that says what it is doing, what it waits for behind a lime tag, or what
 * was last said, with a dot at the end while something is unread. Roomy rows are the phone's,
 * compact rows the sidebar's. The row opens the chat; the face, a button laid over the link, says
 * what the Bot is doing now, and a chip at the end of line 2 opens its topics under it. The open
 * chat's row has a pill behind its words alone, so the grey ground of its topics stays around it.
 */
export function RosterRowView({
  row,
  density,
  selected = false,
  last = false,
  now,
  topics = null,
  ref,
}: {
  row: RosterRow;
  density: Density;
  /** The chat on screen is this Bot's main one. */
  selected?: boolean;
  /** The last row of its group: no hairline under it. */
  last?: boolean;
  now: number;
  /** Null while the Bot has no topics. */
  topics?: RowTopicsChip | null;
  ref?: Ref<HTMLDivElement>;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const machine = useRosterMachine(row.id);
  const [menu, setMenu] = useState(false);
  const press = useLongPress(() => setMenu(true));
  const roomy = density === "roomy";
  const faceSize = ROW_ART[density];
  const time = row.at !== null && row.face !== "offline" ? words.time(row.at, now) : "";
  const live = row.subtitle.kind === "activity" || row.subtitle.kind === "elsewhere";
  const need = row.subtitle.kind === "ask" ? row.subtitle.need : null;
  const line = need ? (need.detail ?? words.need(need)) : words.subtitle(row.subtitle);
  const unavailable = machine?.status && row.subtitle.kind === "unreachable";
  const yields =
    "transition-opacity duration-150 pointer-fine:group-hover/row:opacity-0 pointer-fine:group-has-[[data-row-menu]:focus-visible]/row:opacity-0";

  return (
    <div
      ref={ref}
      className="group/row relative"
      onContextMenu={(event) => {
        event.preventDefault();
        setMenu(true);
      }}
    >
      {selected ? (
        <span
          aria-hidden
          className="absolute inset-y-0.75 start-[calc(var(--words)-0.75rem)] end-1 animate-fade rounded-xl bg-lifted motion-reduce:animate-none"
        />
      ) : null}
      {topics?.open ? (
        <span
          aria-hidden
          className="absolute start-(--rail) bottom-0 w-0.5 -translate-x-1/2 bg-line-strong"
          style={{ top: `calc(50% + ${faceSize / 2 + 3}px)` }}
        />
      ) : null}
      <Link
        to="/bots/$botId"
        params={{ botId: row.id }}
        // The router marks a link current under any topic of its chat unless the address is exact.
        activeOptions={{ exact: true }}
        aria-current={selected ? "page" : undefined}
        data-roster-link={row.id}
        {...press}
        className={cn(
          "relative flex w-full items-center text-left transition-colors duration-150 select-none [-webkit-touch-callout:none]",
          ROW_LINK[density],
          roomy && machine?.status && "py-2",
          roomy ? "group-hover/row:bg-fill-1 active:bg-fill-2" : "active:bg-fill-2",
          !roomy && !selected && "group-hover/row:bg-fill-1/50",
          menu && "bg-fill-2",
        )}
      >
        {/* The face's place; the face itself is the button after the link. */}
        <span
          aria-hidden
          className={cn("flex-none", roomy && !machine?.status && "my-2.5")}
          style={{ width: faceSize, height: faceSize }}
        />
        <span
          className={cn(
            "flex min-w-0 flex-1 flex-col justify-center self-stretch",
            ROW_TEXT[density],
            roomy && !last && "hairline-b",
          )}
        >
          <span className={cn("flex items-baseline gap-2", machine && "flex-wrap gap-y-0")}>
            <span
              className={cn(
                ROW_NAME[density],
                "flex-1 transition-colors duration-300",
                machine && "min-w-1/3",
                row.face === "offline" && "text-ink-2",
              )}
            >
              {row.bot.name}
            </span>
            <MachineLabel machine={machine} inline />
            {time ? (
              <span
                className={cn(
                  ROW_TIME[density],
                  (selected || topics?.open) && "text-ink-2",
                  yields,
                )}
              >
                {time}
              </span>
            ) : null}
          </span>
          <span
            className={unavailable ? "flex min-w-0 items-center justify-between gap-1.5" : ROW_LINE}
          >
            {need ? <NeedTag need={need} grows={!roomy} /> : null}
            {unavailable ? (
              <MachineStatus machine={machine} />
            ) : (
              <span
                key={line}
                className={cn(ROW_LINE_TEXT[density], live ? "text-shimmer" : "text-ink-2")}
              >
                {line}
              </span>
            )}
            {row.unread ? (
              // The "…" button takes the row's end under the pointer, unless the topics' chip has it.
              <UnreadDot className={topics ? undefined : yields} />
            ) : null}
            {topics ? <ChipFace topics={topics} className="invisible" /> : null}
          </span>
          {unavailable ? null : <MachineStatus machine={machine} />}
        </span>
        {row.unread ? <span className="sr-only">{t("roster.unread")}</span> : null}
      </Link>
      <FacePeek
        row={row}
        size={faceSize}
        className="absolute top-1/2 left-3 -translate-y-1/2"
        badge={<PresenceDot face={row.face} density={density} />}
      />
      {topics ? (
        <button
          type="button"
          data-topics-toggle={row.id}
          aria-expanded={topics.open}
          aria-controls={topics.open ? topics.listId : undefined}
          aria-label={[
            row.bot.name,
            t("topics.count", { count: topics.count }),
            topics.running > 0 ? t("topics.running", { count: topics.running }) : null,
          ]
            .filter(Boolean)
            .join(", ")}
          onClick={topics.onToggle}
          className={cn(
            "pressable absolute end-3 rounded-full before:absolute before:-inset-x-2 before:-inset-y-2.5 compact:before:hidden",
            roomy ? "bottom-1.5" : "bottom-1.25",
          )}
        >
          <ChipFace
            topics={topics}
            className="bg-fill-1 text-ink-2 hover:bg-fill-2 hover:text-ink"
          />
        </button>
      ) : null}
      <RowMenu row={row} open={menu} onOpenChange={setMenu} roomy={roomy} above={topics !== null} />
    </div>
  );
}

/**
 * The chip's look. The row draws it twice: unseen in line 2, so the words there end before it in
 * any language, and in the button over the link.
 */
function ChipFace({ topics, className }: { topics: RowTopicsChip; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-7 flex-none items-center gap-1 rounded-full ps-2.25 pe-1.75 text-caption font-medium whitespace-nowrap tabular-nums transition-colors duration-150 compact:h-6 compact:text-footnote",
        className,
      )}
    >
      {topics.running > 0 && !topics.open ? (
        <span className="size-1.75 flex-none rounded-full bg-success" />
      ) : null}
      {t("topics.count", { count: topics.count })}
      <ChevronDown
        strokeWidth={2.4}
        className={cn(
          "size-3 flex-none transition-transform duration-150 motion-reduce:transition-none",
          topics.open && "rotate-180",
        )}
      />
    </span>
  );
}

/** The ink dot that ends a row's second line while its chat holds something unread. */
export function UnreadDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 flex-none animate-pop rounded-full bg-accent", className)}
    />
  );
}

/**
 * The colour of a face's state dot: green at work, amber and pulsing while it waits for a person,
 * grey at rest.
 */
export const STATE_DOT: Record<RosterFace, string> = {
  idle: "bg-ink-3",
  done: "bg-ink-3",
  thinking: "bg-success",
  working: "bg-success",
  waiting: "animate-pulse bg-warning",
  offline: "bg-ink-3",
};

/** Whether a face's state shows a dot at all: only while the Bot works or waits for a person. */
export const showsStateDot = (face: RosterFace) =>
  keptBy("working", face) || keptBy("waiting", face);

/**
 * The dot on a face's bottom-end corner, cut out of the card by a ring of its colour (`className`
 * changes the ring where the card's own colour does), shown only while the Bot works or waits.
 */
export function PresenceDot({
  face,
  density = "roomy",
  className,
}: {
  face: RosterFace;
  density?: Density;
  className?: string;
}) {
  if (!showsStateDot(face)) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute -end-px -bottom-px rounded-full ring-[2.5px] ring-elevated",
        density === "roomy" ? "size-3" : "size-2.75",
        STATE_DOT[face],
        className,
      )}
    />
  );
}

/** The unread mark on a face's corner in the wide frame, cut out of the list's card by a ring. */
export function UnreadMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute size-3.5 animate-pop rounded-full bg-accent ring-[2.5px] ring-elevated",
        className,
      )}
    />
  );
}
