import type { PagePart, Pointing, PointMove } from "@novogent/core";
import { usePartName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { MessageSquarePlus, Minus, MousePointerClick, Plus, X } from "lucide-react";
import { useContext, useEffect, useRef, type KeyboardEvent } from "react";

import { ActionPill } from "@/components/files/file-actions";

import { MarkingContext, type FileMarks } from "./marking";

const MOVES: Partial<Record<string, PointMove>> = {
  ArrowUp: "larger",
  ArrowDown: "smaller",
  ArrowLeft: "previous",
  ArrowRight: "next",
};

/**
 * "Point at something", outside the page it is for: pressing it lets the person choose a part of the
 * page, a second press ends that. Shown only where a message takes comments.
 */
export function PointButton({
  pointing: { mode, start, stop },
  look = "pill",
}: {
  pointing: Pointing;
  /** `bar` for the round controls at a page's end, `row` for those in a panel's header. */
  look?: "pill" | "bar" | "row";
}) {
  const { t } = useTranslation();
  const marking = useContext(MarkingContext);
  const button = useRef<HTMLSpanElement>(null);
  const on = mode !== "off";
  const was = useRef(on);
  useEffect(() => {
    // The bar that held the focus is gone with the mode.
    if (was.current && !on && document.activeElement === document.body)
      button.current?.querySelector("button")?.focus({ preventScroll: true });
    was.current = on;
  }, [on]);
  if (!marking) return null;
  const shared = {
    "data-action": "point",
    "aria-pressed": on,
    "aria-description": t("files.point.hint"),
    onClick: on ? stop : start,
  };
  return (
    <span ref={button} className="contents">
      {look === "pill" ? (
        <ActionPill
          {...shared}
          icon={MousePointerClick}
          label={t("files.point.button")}
          primary={on}
        />
      ) : (
        <IconButton
          {...shared}
          label={t("files.point.button")}
          size={look === "bar" ? "lg" : "sm"}
          variant={on ? "primary" : look === "bar" ? "raised" : "quiet"}
        >
          <MousePointerClick aria-hidden strokeWidth={1.85} />
        </IconButton>
      )}
    </span>
  );
}

/**
 * The line beside a page while the person points at it: what to do, then the part they chose with its
 * own words, the way to a larger or smaller one, and the press that opens a comment on it. The page
 * can claim any part, so only that press makes one. Arrow keys work here as in the page.
 */
export function PointBar({
  pointing,
  marks,
  className,
}: {
  pointing: Pointing;
  marks: FileMarks | null;
  className?: string;
}) {
  const { mode, part, stop, move } = pointing;
  const { t } = useTranslation();
  const partName = usePartName();
  const bar = useRef<HTMLDivElement>(null);
  const comment = useRef<HTMLButtonElement>(null);
  const chosen = part !== null;
  useEffect(() => {
    if (mode === "on") (chosen ? comment.current : bar.current)?.focus({ preventScroll: true });
  }, [mode, chosen]);
  if (!marks || mode === "off") return null;

  const onKeyDown = (event: KeyboardEvent) => {
    const to = MOVES[event.key];
    if (event.key === "Escape") stop();
    else if (to && mode === "on") move(to);
    else return;
    event.preventDefault();
    // Escape would close the panel the page is open in too.
    event.stopPropagation();
  };
  const say = ({ selector, role, words }: PagePart) => {
    if (marks.add(words, { kind: "part", selector, role, said: words !== "" })) stop();
  };
  return (
    <div
      ref={bar}
      role="group"
      aria-label={t("files.point.button")}
      data-pointing={mode}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={cn(
        "flex flex-none animate-rise flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-fill-1 px-4 py-2.5 text-footnote text-ink-2",
        className,
      )}
    >
      <p role="status" className="min-w-0 flex-1 basis-56">
        {mode === "asking" ? (
          t("files.point.asking")
        ) : mode === "silent" ? (
          t("files.point.silent")
        ) : part ? (
          <span data-pointed={part.role} className="flex min-w-0 flex-col">
            <span className="font-medium text-ink">{partName(part.role)}</span>
            {part.words ? (
              <span dir="auto" className="line-clamp-2 break-words">
                {part.words}
              </span>
            ) : null}
          </span>
        ) : (
          <>
            {t("files.point.help")}{" "}
            <span className="hidden pointer-fine:inline">{t("files.point.keys")}</span>
          </>
        )}
      </p>
      <span className="flex flex-wrap items-center gap-2">
        {mode === "on" && part ? (
          <>
            <Button
              size="sm"
              data-action="point-smaller"
              aria-description={t("files.point.smallerHint")}
              icon={<Minus aria-hidden />}
              onClick={() => move("smaller")}
              className="pointer-coarse:min-h-11"
            >
              {t("files.point.smaller")}
            </Button>
            <Button
              size="sm"
              data-action="point-larger"
              aria-description={t("files.point.largerHint")}
              icon={<Plus aria-hidden />}
              onClick={() => move("larger")}
              className="pointer-coarse:min-h-11"
            >
              {t("files.point.larger")}
            </Button>
            <Button
              ref={comment}
              size="sm"
              variant="primary"
              data-action="point-comment"
              icon={<MessageSquarePlus aria-hidden />}
              onClick={() => say(part)}
              className="pointer-coarse:min-h-11"
            >
              {t("files.point.comment")}
            </Button>
          </>
        ) : null}
        {mode === "silent" ? (
          <Button
            size="sm"
            variant="primary"
            data-action="point-whole"
            icon={<MessageSquarePlus aria-hidden />}
            onClick={() => {
              if (marks.add("", { kind: "screen" })) stop();
            }}
            className="pointer-coarse:min-h-11"
          >
            {t("files.point.whole")}
          </Button>
        ) : null}
        <IconButton size="sm" data-action="point-stop" label={t("files.point.stop")} onClick={stop}>
          <X aria-hidden />
        </IconButton>
      </span>
    </div>
  );
}

/** Brings the part a comment names into view when the person asks for its place. */
export function useShownPart(pointing: Pointing, marks: FileMarks | null): void {
  const { show } = pointing;
  const shown = marks?.shown ?? null;
  useEffect(() => {
    if (shown?.mark.place.kind === "part") show(shown.mark.place.selector);
  }, [shown, show]);
}
