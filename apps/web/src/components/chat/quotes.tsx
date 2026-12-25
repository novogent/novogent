import {
  cutQuote,
  holdsWords,
  MAX_QUOTES,
  nthOf,
  placeQuote,
  QUOTE_NOTE_CHARS,
  type DraftQuote,
  type FileMark,
  type MarkPlace,
  type MarkSending,
  type SentMark,
  type SentThing,
  type WordsAround,
} from "@novogent/core";
import { useMarkChanges, usePlaceText } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Popover, PopoverContent } from "@novogent/ui/components/popover";
import { cn } from "@novogent/ui/lib/utils";
import {
  ArrowUp,
  Check,
  ListTodo,
  MessageCircleQuestion,
  TextQuote,
  Trash2,
  X,
} from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import type { Marking, ShownMark } from "@/components/marks/marking";
import { randomId } from "@/lib/random-id";

import { THING_ICONS } from "./at-list";

/** How long a comment's field waits for the pin of a file that is still opening. */
const PIN_WAIT_MS = 1200;
const asWritten = (text: string) => text;

/** A place whose words around it left out what a quote leaves out. */
function cleanPlace(place: MarkPlace, clean: (text: string) => string): MarkPlace {
  const both = ({ before, after }: WordsAround) => ({ before: clean(before), after: clean(after) });
  if (place.kind === "words") return { ...place, around: both(place.around) };
  if (place.kind === "page" && place.around) return { ...place, around: both(place.around) };
  return place;
}

/** Room between the selected words and the offer, and between the offer and the thread's edge. */
const GAP_PX = 8;
/** The offer's height, for the choice of above or below. */
const HEIGHT_PX = 44;

type Place = NonNullable<DraftQuote["from"]>;
interface Picked {
  text: string;
  from: Place | null;
  /** Where the words stand on the screen, and the thread that holds them. */
  words: DOMRect;
  frame: DOMRect;
}

const holder = (node: Node | null): Element | null =>
  node instanceof Element ? node : (node?.parentElement ?? null);

/** The words a person selected inside one reply of `root`. */
function pickedIn(root: HTMLElement): Picked | null {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const card = holder(range.startContainer)?.closest<HTMLElement>("[data-reply-card]");
  if (!card || !root.contains(card)) return null;
  // A triple click ends the range at the start of what follows the paragraph, with none of it.
  if (!card.contains(range.endContainer) && range.endOffset !== 0) return null;
  const text = selection.toString().trim();
  if (!text) return null;
  const words = range.getBoundingClientRect();
  const frame = root.getBoundingClientRect();
  if (words.bottom < frame.top || words.top > frame.bottom) return null;
  const before = document.createRange();
  before.setStart(card, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const id = card.dataset.find;
  const nth = nthOf(card.textContent ?? "", cutQuote(text), before.toString());
  return { text, from: id ? { id, nth } : null, words, frame };
}

/** The stored message a picked passage stands in; none in a group. */
function rowOf(
  thread: RefObject<HTMLElement | null> | undefined,
  from: Place | null,
): number | null {
  const row =
    from &&
    thread?.current
      ?.querySelector(`[data-reply-card][data-find="${CSS.escape(from.id)}"]`)
      ?.closest<HTMLElement>("[data-row]")?.dataset.row;
  return row ? Number(row) : null;
}

/** The quoted words in the thread, or null while their reply is not in it. */
function rangeOf(root: HTMLElement, quote: DraftQuote): { card: HTMLElement; range: Range } | null {
  if (!quote.from) return null;
  const card = root.querySelector<HTMLElement>(
    `[data-reply-card][data-find="${CSS.escape(quote.from.id)}"]`,
  );
  if (!card) return null;
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  const place = placeQuote(
    nodes.map((node) => node.data),
    quote.text,
    quote.from.nth,
  );
  const start = place && nodes[place.start.run];
  const end = place && nodes[place.end.run];
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start, place.start.at);
  range.setEnd(end, place.end.at);
  return { card, range };
}

interface Pin {
  id: string;
  number: number;
  card: HTMLElement;
  x: number;
  y: number;
}
const samePins = (one: Pin[], other: Pin[]) =>
  one.length === other.length &&
  one.every((pin, index) => {
    const twin = other[index];
    return (
      twin?.id === pin.id &&
      twin.number === pin.number &&
      twin.card === pin.card &&
      twin.x === pin.x &&
      twin.y === pin.y
    );
  });

/**
 * The passages of replies a person quotes in their next message: selected words offer Quote and a
 * side question, each quote is marked with its number in the reply, stands as a chip in the message
 * box and takes a comment of its own. A comment is kept as it is typed, so nothing needs saving.
 */
export function useQuotes({
  thread,
  quotes,
  onQuotes,
  wide,
  focus,
  clean = asWritten,
  onAsk,
  onTask,
  onFile,
  mic,
}: {
  /** The replies words are quoted from; none on a page that only takes comments on files. */
  thread?: RefObject<HTMLElement | null>;
  quotes: DraftQuote[];
  onQuotes: (change: (quotes: DraftQuote[]) => DraftQuote[]) => void;
  wide: boolean;
  /** Puts the cursor back into the message box. */
  focus: () => void;
  /** What a quote leaves out of the words (a group's mentions). */
  clean?: (text: string) => string;
  /** Asks about the words beside the running work; without it only quoting is offered. */
  onAsk?: (quote: DraftQuote, question: string) => void;
  /** Makes the words a task; `rowId` is the stored message they stand in. */
  onTask?: ((text: string, rowId: number | null) => void) | undefined;
  /** Opens a commented file, whose reader brings the comment's place into view. */
  onFile?: (mark: FileMark) => void;
  /** A microphone that adds what it hears to a comment. */
  mic?: (onText: (text: string) => void) => ReactNode;
}): {
  add: (text: string) => void;
  /** Keeps something the words name with "@", once however often they do. */
  name: (thing: SentThing) => void;
  strip: ReactNode;
  surface: ReactNode;
  /** What the open files' readers read the comments from and add them to. */
  marking: Marking;
  /** Shows the place of a comment that was sent. */
  showSent: (mark: FileMark, sent: SentMark) => void;
} {
  const { t } = useTranslation();
  const placeText = usePlaceText();
  const changes = useMarkChanges(quotes);
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ quote: DraftQuote; at: DOMRect } | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const count = quotes.length;
  const [shown, setShown] = useState<ShownMark | null>(null);
  // The comment whose file is on its way: its field waits for the pin it stands beside, since the
  // file may open over the whole window.
  const [awaited, setAwaited] = useState<string | null>(null);
  useEffect(() => {
    if (awaited === null) return;
    const timer = setTimeout(() => setAwaited(null), PIN_WAIT_MS);
    return () => clearTimeout(timer);
  }, [awaited]);
  const show = useCallback(
    (at: Omit<ShownMark, "turn">) => {
      setShown((now) => ({ ...at, turn: (now?.turn ?? 0) + 1 }));
      onFile?.(at.mark);
    },
    [onFile],
  );
  const showSent = useCallback(
    (mark: FileMark, { number, words }: SentMark) =>
      show({ id: `sent-${number}`, number, words: words ?? "", mark }),
    [show],
  );
  const comment = useCallback(
    (words: string, mark: FileMark): boolean => {
      if (count >= MAX_QUOTES) {
        toast.error(t("files.marks.tooMany", { count: MAX_QUOTES }));
        return false;
      }
      const id = randomId();
      const place = cleanPlace(mark.place, clean);
      onQuotes((all) => [
        ...all,
        {
          id,
          text: cutQuote(clean(words)) || mark.name,
          note: "",
          from: null,
          mark: { ...mark, place },
        },
      ]);
      setAwaited(id);
      setOpen(id);
      return true;
    },
    [count, onQuotes, clean, t],
  );
  const placed = useCallback((id: string) => setAwaited((now) => (now === id ? null : now)), []);
  const marking = useMemo<Marking>(
    () => ({ quotes, shown, add: comment, open: setOpen, placed }),
    [quotes, shown, comment, placed],
  );

  const put = useCallback(
    (text: string, from: Place | null): string | null => {
      if (count >= MAX_QUOTES) {
        toast.error(t("chat.quotes.tooMany", { count: MAX_QUOTES }));
        return null;
      }
      const id = randomId();
      onQuotes((all) => [...all, { id, text: cutQuote(clean(text)), note: "", from }]);
      return id;
    },
    [count, onQuotes, clean, t],
  );
  const add = useCallback(
    (text: string) => {
      if (put(text, null)) focus();
    },
    [put, focus],
  );
  const name = useCallback(
    ({ label, ...thing }: SentThing) => {
      if (count >= MAX_QUOTES) {
        toast.error(t("chat.quotes.tooMany", { count: MAX_QUOTES }));
        return;
      }
      onQuotes((all) =>
        all.some((quote) => quote.thing?.kind === thing.kind && quote.thing.id === thing.id)
          ? all
          : [...all, { id: randomId(), text: cutQuote(label), note: "", from: null, thing }],
      );
    },
    [count, onQuotes, t],
  );
  const remove = useCallback(
    (id: string) => {
      onQuotes((all) => all.filter((quote) => quote.id !== id));
      setOpen((now) => (now === id ? null : now));
      setShown((now) => (now?.id === id ? null : now));
      focus();
    },
    [onQuotes, focus],
  );
  const note = (id: string, words: string) =>
    onQuotes((all) =>
      all.map((quote) =>
        quote.id === id ? { ...quote, note: words.slice(0, QUOTE_NOTE_CHARS) } : quote,
      ),
    );

  useEffect(() => {
    const root = thread?.current;
    if (!root || !quotes.some((quote) => quote.from)) {
      setPins((now) => (now.length ? [] : now));
      return;
    }
    let frame = 0;
    const mark = () => {
      const found: Pin[] = [];
      const ranges: Range[] = [];
      for (const [index, quote] of quotes.entries()) {
        const at = rangeOf(root, quote);
        if (!at) continue;
        ranges.push(at.range);
        const last = [...at.range.getClientRects()].at(-1);
        const box = at.card.getBoundingClientRect();
        if (last)
          found.push({
            id: quote.id,
            number: index + 1,
            card: at.card,
            x: Math.round(last.right - box.left),
            y: Math.round(last.top - box.top),
          });
      }
      if ("highlights" in CSS) CSS.highlights.set("chat-quoted", new Highlight(...ranges));
      setPins((now) => (samePins(now, found) ? now : found));
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(mark);
    };
    mark();
    const changes = new MutationObserver(later);
    changes.observe(root, { childList: true, subtree: true });
    const sizes = new ResizeObserver(later);
    sizes.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      sizes.disconnect();
      if ("highlights" in CSS) CSS.highlights.delete("chat-quoted");
    };
  }, [thread, quotes]);

  const opened = quotes.find((quote) => quote.id === open && awaited !== open);
  // A picture filling the window is drawn after the one it was opened from, and hides its pin.
  const pinOf = (id: string) =>
    [...document.querySelectorAll<HTMLElement>(`[data-quote-pin="${id}"]`)].at(-1);
  const boxOf = (id: string) => pinOf(id) ?? document.querySelector(`[data-quote-chip="${id}"]`);
  // Beside a comment's pin the person goes on in the file; any other field gives the box back.
  const close = () => {
    const pin = opened?.mark ? pinOf(opened.id) : null;
    setOpen(null);
    if (pin) pin.focus({ preventScroll: true });
    else focus();
  };

  const strip = count ? (
    <ul
      aria-label={t(quotes.every((quote) => quote.thing) ? "chat.named.sent" : "chat.quotes.label")}
      className="flex flex-wrap gap-2"
    >
      {quotes.map((quote, index) =>
        quote.thing ? (
          <ThingChip
            key={quote.id}
            kind={quote.thing.kind}
            label={quote.text}
            onRemove={() => remove(quote.id)}
          />
        ) : (
          <li
            key={quote.id}
            data-quote-chip={quote.id}
            className="flex max-w-full min-w-0 animate-pop items-center rounded-xl bg-fill-1"
          >
            <button
              type="button"
              onClick={() => {
                const pin = pinOf(quote.id);
                pin?.scrollIntoView({ block: "center" });
                if (quote.mark) {
                  if (!pin && onFile) setAwaited(quote.id);
                  show({ id: quote.id, number: index + 1, words: quote.text, mark: quote.mark });
                }
                setOpen(quote.id);
              }}
              title={
                quote.mark
                  ? t("files.marks.open", {
                      number: index + 1,
                      name: quote.mark.name,
                      place: placeText(quote.mark.place),
                    })
                  : t("chat.quotes.open", { number: index + 1, words: quote.text })
              }
              className="pressable flex min-h-11 min-w-0 items-center gap-2 rounded-xl py-1.5 ps-2.5 text-start"
            >
              <QuoteNumber number={index + 1} />
              {quote.mark ? (
                <MarkWords
                  name={quote.mark.name}
                  place={placeText(quote.mark.place)}
                  words={holdsWords(quote.mark.place) ? quote.text : null}
                  note={quote.note}
                  change={changes.get(quote.id)}
                  app={quote.mark.file.kind === "app"}
                />
              ) : (
                <span className="min-w-0">
                  <span className="block max-w-56 truncate text-footnote text-ink-2">
                    {quote.text}
                  </span>
                  {quote.note.trim() ? (
                    <span className="block max-w-56 truncate text-footnote font-medium">
                      {quote.note}
                    </span>
                  ) : null}
                </span>
              )}
            </button>
            <IconButton
              size="sm"
              label={t(quote.mark ? "files.marks.remove" : "chat.quotes.remove", {
                number: index + 1,
              })}
              onClick={() => remove(quote.id)}
              className="pointer-coarse:size-11"
            >
              <X aria-hidden />
            </IconButton>
          </li>
        ),
      )}
    </ul>
  ) : null;

  const surface = (
    <>
      {thread ? (
        <SelectionOffer
          root={thread}
          read={pickedIn}
          actions={[
            {
              action: "quote-selection",
              label: t("chat.actions.quote"),
              icon: <TextQuote aria-hidden />,
              onPick: (picked) => {
                const id = put(picked.text, picked.from);
                if (id) setOpen(id);
              },
            },
            ...(onAsk
              ? [
                  {
                    action: "ask-selection",
                    label: t("chat.quotes.ask"),
                    icon: <MessageCircleQuestion aria-hidden />,
                    onPick: (picked: Picked) =>
                      setAsking({
                        quote: {
                          id: "aside",
                          text: cutQuote(clean(picked.text)),
                          note: "",
                          from: picked.from,
                        },
                        at: picked.words,
                      }),
                  },
                ]
              : []),
            ...(onTask
              ? [
                  {
                    action: "task-selection",
                    label: t("chat.take.passage"),
                    icon: <ListTodo aria-hidden />,
                    onPick: ({ text, from }: Picked) => onTask(clean(text), rowOf(thread, from)),
                  },
                ]
              : []),
          ]}
        />
      ) : null}
      {pins.map((pin) =>
        createPortal(
          <button
            type="button"
            data-quote-pin={pin.id}
            // Drawn from an attribute: as text it would be selected and searched with the reply.
            data-number={pin.number}
            aria-label={t("chat.quotes.pin", { number: pin.number })}
            onClick={() => setOpen(pin.id)}
            className="quote-pin pressable absolute grid size-6 place-items-center rounded-full rounded-es-none bg-accent text-caption font-semibold text-accent-ink tabular-nums ring-2 ring-elevated select-none after:absolute after:size-11"
            style={{ left: pin.x - 6, top: pin.y - 22 }}
          />,
          pin.card,
          pin.id,
        ),
      )}
      <QuoteLayer
        open={opened !== undefined}
        wide={wide}
        title={
          opened?.mark
            ? t("files.marks.title", { name: opened.mark.name })
            : t("chat.quotes.comment")
        }
        at={() => (open ? (boxOf(open)?.getBoundingClientRect() ?? null) : null)}
        onClose={close}
      >
        {opened ? (
          <WordsForm
            key={opened.id}
            words={
              opened.mark && !holdsWords(opened.mark.place)
                ? `${opened.mark.name}, ${placeText(opened.mark.place)}`
                : opened.text
            }
            value={opened.note}
            onValue={(words) => note(opened.id, words)}
            placeholder={t(opened.mark ? "files.marks.placeholder" : "chat.quotes.placeholder")}
            maxLength={QUOTE_NOTE_CHARS}
            onDone={close}
            done={
              <>
                <Check aria-hidden />
                <span className="sr-only">{t("chat.quotes.done")}</span>
              </>
            }
            start={
              <IconButton
                label={t(opened.mark ? "files.marks.drop" : "chat.quotes.drop")}
                onClick={() => remove(opened.id)}
              >
                <Trash2 aria-hidden />
              </IconButton>
            }
            mic={mic?.((heard) =>
              note(opened.id, opened.note.trim() ? `${opened.note.trimEnd()} ${heard}` : heard),
            )}
          />
        ) : null}
      </QuoteLayer>
      {onAsk ? (
        <AskAside
          asking={asking}
          wide={wide}
          onClose={() => {
            setAsking(null);
            focus();
          }}
          onAsk={onAsk}
          mic={mic}
        />
      ) : null}
    </>
  );
  return { add, name, strip, surface, marking, showSent };
}

/** Something the message names with "@", which can only be left out again. */
function ThingChip({
  kind,
  label,
  onRemove,
}: {
  kind: SentThing["kind"];
  label: string;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const Icon = THING_ICONS[kind];
  return (
    <li
      data-thing-chip={kind}
      className="flex min-h-11 max-w-full min-w-0 animate-pop items-center gap-2 rounded-xl bg-fill-1 ps-2.5"
    >
      <Icon aria-hidden className="size-4 flex-none text-ink-2" />
      <span dir="auto" className="max-w-56 min-w-0 truncate text-footnote font-medium">
        {label}
      </span>
      <IconButton
        size="sm"
        label={t("chat.named.remove", { name: label })}
        onClick={onRemove}
        className="pointer-coarse:size-11"
      >
        <X aria-hidden />
      </IconButton>
    </li>
  );
}

/** What a chip says of a comment on a file: the file and the place, then the note or the words. */
function MarkWords({
  name,
  place,
  words,
  note,
  change,
  app,
}: {
  name: string;
  place: string;
  words: string | null;
  note: string;
  /** What became of the file since it was marked. */
  change?: MarkSending["change"];
  /** The comment is on a company app. */
  app: boolean;
}) {
  const { t } = useTranslation();
  const second = note.trim() || words;
  return (
    <span className="min-w-0">
      <span className="flex max-w-64 gap-1.5 text-footnote text-ink-2">
        <span dir="auto" className="min-w-0 truncate">
          {name}
        </span>
        <span className="flex-none">{place}</span>
      </span>
      {second ? (
        <span className={cn("block max-w-64 truncate text-footnote", note.trim() && "font-medium")}>
          {second}
        </span>
      ) : null}
      {change ? (
        <span data-mark-change={change} className="block text-caption text-warning">
          {change === "gone"
            ? t(app ? "files.marks.appGone" : "files.marks.gone")
            : t(app ? "files.marks.appChanged" : "files.marks.changed")}
        </span>
      ) : null}
    </span>
  );
}

function QuoteNumber({ number }: { number: number }) {
  return (
    <span
      aria-hidden
      className="grid size-5 flex-none place-items-center rounded-full bg-accent text-caption font-semibold text-accent-ink tabular-nums"
    >
      {number}
    </span>
  );
}

/** A question about quoted words, answered beside the Bot's work rather than in it. */
function AskAside({
  asking,
  wide,
  onClose,
  onAsk,
  mic,
}: {
  asking: { quote: DraftQuote; at: DOMRect } | null;
  wide: boolean;
  onClose: () => void;
  onAsk: (quote: DraftQuote, question: string) => void;
  mic: ((onText: (text: string) => void) => ReactNode) | undefined;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState("");
  useEffect(() => setQuestion(""), [asking]);
  return (
    <QuoteLayer
      open={asking !== null}
      wide={wide}
      title={t("chat.quotes.ask")}
      at={() => asking?.at ?? null}
      onClose={onClose}
    >
      {asking ? (
        <WordsForm
          words={asking.quote.text}
          value={question}
          onValue={setQuestion}
          placeholder={t("chat.quotes.askPlaceholder")}
          disabled={!question.trim()}
          onDone={() => {
            if (!question.trim()) return;
            onAsk(asking.quote, question.trim());
            onClose();
          }}
          done={
            <>
              <ArrowUp aria-hidden />
              <span className="sr-only">{t("chat.quotes.send")}</span>
            </>
          }
          mic={mic?.((heard) =>
            setQuestion((now) => (now.trim() ? `${now.trimEnd()} ${heard}` : heard)),
          )}
        />
      ) : null}
    </QuoteLayer>
  );
}

/** Beside the words in the wide frame; a sheet on a phone, where the keyboard would cover it. */
function QuoteLayer({
  open,
  wide,
  title,
  at,
  onClose,
  children,
}: {
  open: boolean;
  wide: boolean;
  title: string;
  at: () => DOMRect | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const last = useRef(new DOMRect());
  // Over a file that fills the window, the field stands in the same modal layer: all else is inert.
  const layer = open
    ? ([...document.querySelectorAll<HTMLElement>("dialog:modal")].at(-1) ?? null)
    : null;
  if (!wide)
    return (
      <Sheet open={open} onOpenChange={(next) => (next ? undefined : onClose())} title={title}>
        {children}
      </Sheet>
    );
  return (
    <Popover open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <PopoverContent
        anchor={{ getBoundingClientRect: () => (last.current = at() ?? last.current) }}
        side="top"
        align="center"
        sideOffset={GAP_PX}
        aria-label={title}
        finalFocus={false}
        {...(layer
          ? {
              container: layer,
              // Escape closes the field alone, not the file it stands over.
              onKeyDown: (event: KeyboardEvent) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                event.stopPropagation();
                onClose();
              },
            }
          : {})}
        data-quote-layer=""
        className="w-88 rounded-2xl p-3"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** The quoted words over a field for what the person has to say about them. */
function WordsForm({
  words,
  value,
  onValue,
  placeholder,
  maxLength,
  disabled = false,
  onDone,
  done,
  start,
  mic,
}: {
  words: string;
  value: string;
  onValue: (value: string) => void;
  placeholder: string;
  maxLength?: number;
  disabled?: boolean;
  onDone: () => void;
  done: ReactNode;
  start?: ReactNode;
  mic?: ReactNode;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // The sheet takes the focus as it opens; the field follows it.
    const frame = requestAnimationFrame(() => {
      const field = ref.current;
      field?.focus();
      field?.setSelectionRange(field.value.length, field.value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (coarse ? !(event.metaKey || event.ctrlKey) : event.shiftKey) return;
    event.preventDefault();
    onDone();
  };
  return (
    <form
      className="relative flex flex-col gap-2 rounded-xl"
      onSubmit={(event) => {
        event.preventDefault();
        onDone();
      }}
    >
      <p className="line-clamp-2 border-s-3 border-line-strong ps-2.5 text-footnote break-words text-ink-2">
        {words}
      </p>
      <textarea
        ref={ref}
        data-draft-kept=""
        value={value}
        rows={1}
        maxLength={maxLength}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(event) => onValue(event.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-40 min-h-11 w-full resize-none bg-transparent px-1 py-2.5 text-body leading-6 outline-none placeholder:text-ink-3"
      />
      <div className="flex items-center gap-1.5">
        {start}
        <span className="flex-1" />
        {mic}
        <Button type="submit" variant="primary" disabled={disabled} data-quote-done="">
          {done}
        </Button>
      </div>
    </form>
  );
}

/** Selected words on the screen, and the box their offer stays inside. */
export interface Offered {
  words: DOMRect;
  frame: DOMRect;
}
export interface OfferAction<T> {
  action: string;
  label: string;
  icon: ReactNode;
  onPick: (picked: T) => void;
}

/** Beside words selected inside `root`, what can be done with them; `read` says which are its own. */
export function SelectionOffer<T extends Offered>({
  root: held,
  read: readIn,
  actions,
}: {
  root: RefObject<HTMLElement | null>;
  read: (root: HTMLElement) => T | null;
  actions: readonly OfferAction<T>[];
}) {
  const [picked, setPicked] = useState<T | null>(null);
  const read = useCallback(
    () => setPicked(held.current ? readIn(held.current) : null),
    [held, readIn],
  );

  useEffect(() => {
    let pressed = false;
    // While the pointer still drags, the offer would run after it.
    const onDown = () => void (pressed = true);
    const onUp = () => {
      pressed = false;
      // The browser settles the selection after the event that ended it.
      requestAnimationFrame(read);
    };
    const onChange = () => {
      if (!pressed || document.getSelection()?.isCollapsed) read();
    };
    // Whatever scrolls around the words moves them: the thread, a panel or the page.
    const scrolled = { passive: true, capture: true };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("selectionchange", onChange);
    document.addEventListener("scroll", read, scrolled);
    window.addEventListener("resize", read);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("scroll", read, scrolled);
      window.removeEventListener("resize", read);
    };
  }, [read]);

  if (!picked) return null;
  return (
    <OfferBar
      picked={picked}
      actions={actions}
      within={held.current?.closest("dialog") ?? null}
      onTaken={() => {
        document.getSelection()?.removeAllRanges();
        setPicked(null);
      }}
    />
  );
}

/** The offer itself, over the page or, for words of a modal layer, inside it. */
export function OfferBar<T extends Offered>({
  picked,
  actions,
  within,
  onTaken,
}: {
  picked: T;
  actions: readonly OfferAction<T>[];
  within: HTMLElement | null;
  onTaken: () => void;
}) {
  const { words, frame } = picked;
  const wanted = actions.length > 2 ? 368 : actions.length > 1 ? 256 : 112;
  const half = Math.min(wanted, frame.width) / 2;
  // A finger's own selection menu stands above the words, so the offer goes below them.
  const above =
    !window.matchMedia("(pointer: coarse)").matches && words.top - HEIGHT_PX - GAP_PX > frame.top;
  // A press would drop the selection before the click reads it.
  const keep = (event: { preventDefault: () => void }) => event.preventDefault();
  return createPortal(
    <div
      // The buttons' own fill is see-through, and they stand over the thread's text.
      className="fixed z-40 flex w-max -translate-x-1/2 animate-fade items-center rounded-full bg-elevated shadow-float"
      style={{
        left: Math.min(
          Math.max(words.left + words.width / 2, frame.left + half),
          frame.right - half,
        ),
        top: above
          ? words.top - HEIGHT_PX
          : Math.min(words.bottom + GAP_PX, frame.bottom - HEIGHT_PX - GAP_PX),
      }}
    >
      {actions.map(({ action, label, icon, onPick }, index) => (
        <Fragment key={action}>
          {index ? <span aria-hidden className="h-4.5 w-px bg-line-strong" /> : null}
          <Button
            size="sm"
            variant="quiet"
            data-action={action}
            icon={icon}
            onPointerDown={keep}
            onMouseDown={keep}
            onClick={() => {
              onPick(picked);
              onTaken();
            }}
            className={cn(
              "min-h-9 text-ink pointer-coarse:min-h-11",
              index > 0 && "rounded-s-none",
              index < actions.length - 1 && "rounded-e-none",
            )}
          >
            {label}
          </Button>
        </Fragment>
      ))}
    </div>,
    within ?? document.body,
  );
}
