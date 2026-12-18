import { findIn, pickPassage, readSeek, seekMarks } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import "./palette.css";

const HIGHLIGHT = "palette-seek";
/** How long the chat must stay still before a weaker match is taken. */
const QUIET_MS = 1_200;
/** After this the chat has drawn what it will draw on its own. */
const GIVE_UP_MS = 15_000;

/**
 * Lands a chat on the message a search found (`?seek=` on the chat's address). It reads the
 * messages the chat draws (`[data-find]`, the same text Find in chat reads) against the found
 * passage as they arrive, scrolls the best one into view and marks the searched words.
 */
export function SeekMessage({ seek }: { seek: string }) {
  const { t } = useTranslation();
  const [found, setFound] = useState(false);

  useEffect(() => {
    const target = readSeek(seek);
    const log = document.querySelector<HTMLElement>("[role='log']");
    if (!target || !log) return;
    let finished = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let stopMarks: (() => void) | undefined;

    const attempt = (moment: "changed" | "quiet" | "last") => {
      if (finished) return;
      const elements = [...log.querySelectorAll<HTMLElement>("[data-find]")];
      // A chat still loading has drawn nothing yet: quiet is not settled.
      if (elements.length === 0 && moment !== "last") return;
      const messages = elements.map((element) => ({
        text: element.textContent ?? "",
        from: element.closest("[data-role='user']") ? ("you" as const) : ("bot" as const),
      }));
      const element = elements[pickPassage(messages, target, moment !== "changed")];
      if (element) {
        finished = true;
        element.scrollIntoView({ block: "center" });
        // The chat keeps to its end until the reader scrolls away; this scroll is the reader's.
        log.dispatchEvent(new Event("scroll"));
        stopMarks = markWords(element, seekMarks(target));
        setFound(true);
      } else if (moment !== "changed") {
        finished = true;
        toast(t("palette.seek.missing"));
      }
    };

    const observer = new MutationObserver(() => {
      attempt("changed");
      clearTimeout(quiet);
      quiet = setTimeout(() => attempt("quiet"), QUIET_MS);
    });
    observer.observe(log, { childList: true, subtree: true, characterData: true });
    attempt("changed");
    quiet = setTimeout(() => attempt("quiet"), QUIET_MS);
    const last = setTimeout(() => attempt("last"), GIVE_UP_MS);
    return () => {
      finished = true;
      observer.disconnect();
      clearTimeout(quiet);
      clearTimeout(last);
      stopMarks?.();
    };
  }, [seek, t]);

  return (
    <p role="status" className="sr-only">
      {found ? t("palette.seek.found") : ""}
    </p>
  );
}

const canHighlight = () => typeof CSS !== "undefined" && "highlights" in CSS;

/** Marks `words` inside `element` until the person next presses a key or touches the page. */
function markWords(element: HTMLElement, words: string[]): () => void {
  if (!canHighlight()) return () => undefined;
  const nodes: Text[] = [];
  const starts: number[] = [];
  let length = 0;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text)) continue;
    nodes.push(node);
    starts.push(length);
    length += node.data.length;
  }
  const text = nodes.map((node) => node.data).join("");
  // The text node an offset falls in, and the offset inside it.
  const at = (offset: number): [Text, number] | null => {
    let index = starts.length - 1;
    while (index > 0 && (starts[index] ?? 0) > offset) index--;
    const node = nodes[index];
    return node ? [node, Math.min(offset - (starts[index] ?? 0), node.data.length)] : null;
  };
  const ranges = words.flatMap((word) =>
    findIn(text, word).flatMap(([start, end]) => {
      const from = at(start);
      const to = at(end);
      if (!from || !to) return [];
      const range = new Range();
      range.setStart(...from);
      range.setEnd(...to);
      return [range];
    }),
  );
  CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
  const clear = () => {
    CSS.highlights.delete(HIGHLIGHT);
    window.removeEventListener("pointerdown", clear, true);
    window.removeEventListener("keydown", clear, true);
  };
  window.addEventListener("pointerdown", clear, true);
  window.addEventListener("keydown", clear, true);
  return clear;
}
