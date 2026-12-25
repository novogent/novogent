import {
  markedFileKey,
  type DraftQuote,
  type FileMark,
  type MarkedFile,
  type MarkPlace,
  type SentMark,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { MessageSquarePlus } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";

import { ActionPill } from "@/components/files/file-actions";

import "./marks.css";

/** A comment's place a person asked to see: one of the message being written, or one that was sent. */
export interface ShownMark {
  id: string;
  number: number;
  words: string;
  mark: FileMark;
  /** Grows with each asking, so the same place comes into view again. */
  turn: number;
}

/**
 * The comments on files the message being written carries, as the open files read and add to them.
 * Null where no message takes any: a task's files, a file someone sent.
 */
export interface Marking {
  quotes: readonly DraftQuote[];
  shown: ShownMark | null;
  /** Adds a comment and opens its field; false when the message is full. */
  add: (words: string, mark: FileMark) => boolean;
  /** Opens the field of a comment whose place is on the screen. */
  open: (id: string) => void;
  /** Says that a comment's pin is drawn, so its field can stand beside it. */
  placed: (id: string) => void;
  /** Beside the Comment button: whom the comments go to, where the page does not say it. */
  target?: ReactNode;
}

export const MarkingContext = createContext<Marking | null>(null);

/** Opens the file of a comment in a sent message, at its place; null where the page cannot. */
export const SentMarkContext = createContext<((mark: SentMark) => void) | null>(null);

/** A file as its reader knows it, so a comment on it can name it and its version. */
export interface MarkableFile {
  file: MarkedFile;
  name: string;
  at: number | null;
  size: number | null;
}

/** A comment as the reader of its file draws it. */
export interface ViewMark {
  id: string;
  number: number;
  words: string;
  place: MarkPlace;
  /** From a message already sent: it is shown, not opened. */
  sent: boolean;
}

export interface FileMarks {
  marks: readonly ViewMark[];
  /** The place to bring into view, a new object each time it is asked for. */
  shown: ShownMark | null;
  add: (words: string, place: MarkPlace) => boolean;
  open: (id: string) => void;
  placed: (id: string) => void;
  target: ReactNode;
}

/** The comments on one open file, or null where files take none. */
export function useFileMarks(file: MarkableFile | null): FileMarks | null {
  const marking = useContext(MarkingContext);
  const key = file && markedFileKey(file.file);
  return useMemo(() => {
    if (!marking || !file) return null;
    const { quotes, add, open, placed, target } = marking;
    const shown =
      marking.shown && markedFileKey(marking.shown.mark.file) === key ? marking.shown : null;
    const marks = quotes.flatMap(({ id, text, mark }, index): ViewMark[] =>
      mark && markedFileKey(mark.file) === key
        ? [{ id, number: index + 1, words: text, place: mark.place, sent: false }]
        : [],
    );
    if (shown && !quotes.some(({ id }) => id === shown.id))
      marks.push({
        id: shown.id,
        number: shown.number,
        words: shown.words,
        place: shown.mark.place,
        sent: true,
      });
    return {
      marks,
      shown,
      add: (words, place) =>
        add(words || file.name, {
          file: file.file,
          name: file.name.slice(0, 255),
          version: { at: file.at, size: file.size },
          place,
        }),
      open,
      placed,
      target,
    };
  }, [marking, file, key]);
}

/**
 * The Comment button of an open file, the same in every reader: it marks at once what the reader can
 * tell (`onPress`), or turns the marking on and off (`pressed`).
 */
export function CommentButton({
  marks,
  hint,
  pressed,
  onPress,
  compact,
}: {
  marks: FileMarks;
  /** What a press marks in this kind of file. */
  hint: string;
  pressed?: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {marks.target}
      <ActionPill
        data-action="comment"
        icon={MessageSquarePlus}
        label={t("files.marks.comment")}
        aria-description={hint}
        aria-pressed={pressed}
        compact={compact}
        primary={pressed}
        // A press would drop the words selected before the click reads them.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onPress}
      />
    </span>
  );
}

const PIN =
  "mark-pin absolute z-1 grid size-6 place-items-center rounded-full rounded-es-none bg-accent text-caption font-semibold text-accent-ink tabular-nums ring-2 ring-elevated select-none";

/** The askings whose place came into view, so a pin drawn again does not scroll to it again. */
const SEEN = new WeakSet<ShownMark>();

/** A comment's number at its place, opening its field; drawn from an attribute, so it is no text of the file. */
export function MarkPin({
  mark,
  marks,
  className,
  style,
}: {
  mark: ViewMark;
  marks: FileMarks;
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useTranslation();
  const { placed, shown } = marks;
  const button = useRef<HTMLButtonElement>(null);
  const still = useRef<HTMLSpanElement>(null);
  useEffect(() => placed(mark.id), [placed, mark.id]);
  useEffect(() => {
    if (shown?.id !== mark.id || SEEN.has(shown)) return;
    SEEN.add(shown);
    (button.current ?? still.current)?.scrollIntoView({ block: "center", inline: "nearest" });
  }, [shown, mark.id]);
  if (mark.sent)
    return (
      <span
        ref={still}
        aria-hidden
        data-sent-pin={mark.number}
        data-number={mark.number}
        className={cn(PIN, "pointer-events-none", className)}
        style={style}
      />
    );
  return (
    <button
      ref={button}
      type="button"
      data-quote-pin={mark.id}
      data-number={mark.number}
      aria-label={t("files.marks.pin", { number: mark.number })}
      onClick={(event) => {
        event.stopPropagation();
        marks.open(mark.id);
      }}
      className={cn(PIN, "pressable after:absolute after:size-11", className)}
      style={style}
    />
  );
}

/** The pins of comments that stand for the whole of what is shown, on its upper edge. */
export function CornerPins({
  marks,
  list,
  className,
}: {
  marks: FileMarks;
  list: readonly ViewMark[];
  className?: string;
}) {
  if (list.length === 0) return null;
  return (
    <span className={cn("pointer-events-none absolute start-4 -top-3 z-2 flex gap-5", className)}>
      {list.map((mark) => (
        <MarkPin key={mark.id} mark={mark} marks={marks} className="pointer-events-auto relative" />
      ))}
    </span>
  );
}
