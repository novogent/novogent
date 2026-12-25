import {
  linesOf,
  nthAround,
  placeQuote,
  wordsAround,
  type MarkPlace,
  type WordsAround,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Copy, MessageSquarePlus } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { SelectionOffer, type Offered } from "@/components/chat/quotes";
import { useCopy } from "@/components/chat/use-copy";

import { CommentButton, CornerPins, MarkPin, type FileMarks, type ViewMark } from "./marking";

/** The text a reader draws, without what its own buttons say. */
function runsOf(content: HTMLElement): Text[] {
  const runs: Text[] = [];
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (node instanceof Text && !node.parentElement?.closest("button")) runs.push(node);
  return runs;
}
const wholeOf = (runs: readonly Text[]) => runs.map((run) => run.data).join("");

/** The part of `root` in view: its box inside the window and every box around it that scrolls. */
export function visibleBox(root: HTMLElement): DOMRect {
  const box = root.getBoundingClientRect();
  let left = Math.max(box.left, 0);
  let top = Math.max(box.top, 0);
  let right = Math.min(box.right, window.innerWidth);
  let bottom = Math.min(box.bottom, window.innerHeight);
  for (let at = root.parentElement; at && at !== document.body; at = at.parentElement) {
    if (getComputedStyle(at).overflowY === "visible") continue;
    const outer = at.getBoundingClientRect();
    left = Math.max(left, outer.left);
    top = Math.max(top, outer.top);
    right = Math.min(right, outer.right);
    bottom = Math.min(bottom, outer.bottom);
  }
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}

/** Words selected in an open file, and where they stand in the text its reader draws. */
export interface PickedWords extends Offered {
  text: string;
  whole: string;
  start: number;
  end: number;
}

/** The words selected in `content`, whose offer stays inside the visible part of `root`. */
function pickWords(root: HTMLElement, content: HTMLElement): PickedWords | null {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!content.contains(range.startContainer)) return null;
  // A triple click ends the range at the start of what follows, with none of it.
  if (!content.contains(range.endContainer) && range.endOffset !== 0) return null;
  const runs = runsOf(content);
  let start: number | null = null;
  let end = 0;
  let length = 0;
  for (const run of runs) {
    if (run === range.startContainer) start = length + range.startOffset;
    else if (start === null && range.comparePoint(run, 0) === 0) start = length;
    if (run === range.endContainer) end = length + range.endOffset;
    else if (range.comparePoint(run, run.length) === 0) end = length + run.length;
    length += run.length;
  }
  if (start === null || end <= start) return null;
  const whole = wholeOf(runs);
  const raw = whole.slice(start, end);
  if (!raw.trim()) return null;
  start += raw.length - raw.trimStart().length;
  end -= raw.length - raw.trimEnd().length;
  const words = range.getBoundingClientRect();
  const frame = visibleBox(root);
  if (words.bottom < frame.top || words.top > frame.bottom) return null;
  return { text: selection.toString().trim() || raw.trim(), whole, start, end, words, frame };
}

export const aroundOf = (place: MarkPlace): WordsAround | null =>
  place.kind === "words" || place.kind === "page" ? place.around : null;

interface Found {
  pins: { id: string; x: number; y: number }[];
  /** Comments whose words are not in the text any more. */
  lost: string[];
}
const NOTHING: Found = { pins: [], lost: [] };

/** Marks the commented words of `content` and says where their pins go inside `root`. */
function useFoundWords(
  root: RefObject<HTMLElement | null>,
  contentOf: () => HTMLElement | null,
  marks: readonly ViewMark[],
): Found {
  const [found, setFound] = useState(NOTHING);
  useEffect(() => {
    const box = root.current;
    const content = contentOf();
    const own = marks.filter(({ place }) => aroundOf(place));
    if (!box || !content || own.length === 0) {
      setFound(NOTHING);
      return;
    }
    let frame = 0;
    const mark = () => {
      const runs = runsOf(content);
      const texts = runs.map((run) => run.data);
      const whole = texts.join("");
      const ranges: Range[] = [];
      const next: Found = { pins: [], lost: [] };
      const outer = box.getBoundingClientRect();
      // A reader that has not drawn its text yet has lost nothing.
      for (const { id, words, place } of whole ? own : []) {
        const nth = nthAround(whole, words, aroundOf(place) ?? { before: "", after: "" });
        const at = nth === null ? null : placeQuote(texts, words, nth);
        const from = at && runs[at.start.run];
        const to = at && runs[at.end.run];
        if (!from || !to) {
          next.lost.push(id);
          continue;
        }
        const range = document.createRange();
        range.setStart(from, at.start.at);
        range.setEnd(to, at.end.at);
        ranges.push(range);
        const last = [...range.getClientRects()].at(-1);
        if (last)
          next.pins.push({
            id,
            x: Math.round(Math.min(Math.max(last.right - outer.left, 6), outer.width - 18)),
            y: Math.round(Math.max(last.top - outer.top, 22)),
          });
      }
      if ("highlights" in CSS) CSS.highlights.set("file-marked", new Highlight(...ranges));
      setFound((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(mark);
    };
    mark();
    const changes = new MutationObserver(later);
    changes.observe(content, { childList: true, characterData: true, subtree: true });
    const sizes = new ResizeObserver(later);
    sizes.observe(box);
    box.addEventListener("scroll", later, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      sizes.disconnect();
      box.removeEventListener("scroll", later, { capture: true });
      if ("highlights" in CSS) CSS.highlights.delete("file-marked");
    };
  }, [root, contentOf, marks]);
  return found;
}

/**
 * The comments on words of what `root` holds: the offer beside selected words, the mark and pin of
 * each comment, and in the corner the pins of comments on the whole of it. Stands inside `root`,
 * which is `relative`. `placeOf` names the place of picked words.
 */
export function WordMarks({
  root,
  contentOf,
  marks,
  list,
  placeOf,
}: {
  root: RefObject<HTMLElement | null>;
  contentOf: () => HTMLElement | null;
  marks: FileMarks;
  /** The comments that belong to what `root` shows now. */
  list: readonly ViewMark[];
  placeOf: (picked: PickedWords) => MarkPlace;
}) {
  const { t } = useTranslation();
  const { copy } = useCopy();
  const found = useFoundWords(root, contentOf, list);
  const read = useCallback(
    (box: HTMLElement) => {
      const content = contentOf();
      return content ? pickWords(box, content) : null;
    },
    [contentOf],
  );
  const corner = list.filter(({ id, place }) => !aroundOf(place) || found.lost.includes(id));
  return (
    <>
      <SelectionOffer
        root={root}
        read={read}
        actions={[
          {
            action: "comment-selection",
            label: t("files.marks.comment"),
            icon: <MessageSquarePlus aria-hidden />,
            onPick: (picked) => marks.add(picked.text, placeOf(picked)),
          },
          {
            action: "copy-selection",
            label: t("files.marks.copy"),
            icon: <Copy aria-hidden />,
            onPick: (picked) => void copy(picked.text),
          },
        ]}
      />
      {found.pins.map(({ id, x, y }) => {
        const mark = list.find((each) => each.id === id);
        return mark ? (
          <MarkPin key={id} mark={mark} marks={marks} style={{ left: x - 6, top: y - 22 }} />
        ) : null;
      })}
      <CornerPins marks={marks} list={corner} />
    </>
  );
}

/** Marks the words selected in `content` now, or with none the place `otherwise` names. */
export function commentHere(
  marks: FileMarks,
  root: HTMLElement | null,
  content: HTMLElement | null,
  placeOf: (picked: PickedWords) => MarkPlace,
  otherwise: MarkPlace,
): void {
  const picked = root && content ? pickWords(root, content) : null;
  if (marks.add(picked?.text ?? "", picked ? placeOf(picked) : otherwise))
    document.getSelection()?.removeAllRanges();
}

/**
 * A text file's reader with its comments. `content` finds the text inside what the reader draws;
 * `own` is the file's text where the reader draws it as it is, so a place can name its lines.
 */
export function MarkedText({
  marks,
  content,
  own,
  children,
}: {
  marks: FileMarks | null;
  content?: string;
  own: string | null;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const contentOf = useCallback((): HTMLElement | null => {
    const first = root.current?.firstElementChild;
    if (content) return root.current?.querySelector<HTMLElement>(content) ?? null;
    return first instanceof HTMLElement ? first : null;
  }, [content]);
  const placeOf = useCallback(
    ({ whole, start, end }: PickedWords): MarkPlace => ({
      kind: "words",
      around: wordsAround(whole, start, end),
      lines: own?.startsWith(whole) ? linesOf(whole, start, end) : null,
    }),
    [own],
  );
  if (!marks) return children;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <CommentButton
          marks={marks}
          hint={t("files.marks.wordsHint")}
          onPress={() => commentHere(marks, root.current, contentOf(), placeOf, { kind: "file" })}
        />
      </div>
      <div ref={root} className="relative">
        {children}
        <WordMarks
          root={root}
          contentOf={contentOf}
          marks={marks}
          list={marks.marks}
          placeOf={placeOf}
        />
      </div>
    </div>
  );
}
