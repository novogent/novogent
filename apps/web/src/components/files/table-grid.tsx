import { cellAddress, cellAt } from "@novogent/core";
import { usePlaceText } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useVirtualizer } from "@tanstack/react-virtual";
import { MessageSquarePlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { CommentButton, MarkPin, type FileMarks, type ViewMark } from "@/components/marks/marking";

const ROW = 32;
/** A cell's width in rem, as `w-40` draws it. */
const COLUMN = 10;
const CELL = "w-40 flex-none truncate px-2.5 leading-8";
/** The rows whose words a comment on cells takes along; the message cuts them to a quote's length. */
const QUOTED_ROWS = 50;

/** How far each arrow key moves: rows down, then columns on. */
const STEPS: Record<string, readonly [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

interface Cell {
  /** The row and column in the file, counted from 0. */
  row: number;
  column: number;
}
interface Picked {
  from: Cell;
  to: Cell;
}

const spanOf = ({ from, to }: Picked) => ({
  top: Math.min(from.row, to.row),
  bottom: Math.max(from.row, to.row),
  left: Math.min(from.column, to.column),
  right: Math.max(from.column, to.column),
});
const holds = (span: ReturnType<typeof spanOf>, row: number, column: number) =>
  row >= span.top && row <= span.bottom && column >= span.left && column <= span.right;

/** The cell a pointer is over, from the attribute it carries while cells are picked. */
function cellUnder(event: PointerEvent): Cell | null {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  const [row, column] = (under?.closest<HTMLElement>("[data-cell]")?.dataset.cell ?? "")
    .split(":")
    .map(Number);
  return row === undefined || column === undefined || Number.isNaN(row) ? null : { row, column };
}

/**
 * Rows of a table file under a sticky first row, scrolled in a window: only the rows in view are
 * drawn. `kind` names the data attributes a test finds the table and its rows by. With `marks`, a
 * person picks cells to comment on: a press, a drag or the arrow keys, and on touch the two corners.
 */
export function TableGrid({
  head,
  body,
  rows,
  kind,
  label,
  marks,
  sheet = null,
}: {
  head: readonly string[];
  body: readonly (readonly string[])[];
  /** Each row's number in the file from 0, the first row's included, where rows were left out. */
  rows?: readonly number[];
  kind: "csv" | "sheet";
  label: string;
  marks: FileMarks | null;
  /** The name of the workbook's sheet these rows are. */
  sheet?: string | null;
}) {
  const { t } = useTranslation();
  const placeText = usePlaceText();
  const scroller = useRef<HTMLDivElement>(null);
  const columns = Math.max(head.length, ...body.slice(0, 50).map((row) => row.length), 1);
  const virtual = useVirtualizer({
    count: body.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    overscan: 12,
  });
  const width = `${columns * COLUMN}rem`;
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const dragging = useRef(false);

  // Rows stand by their place in the list, comments by the row's number in the file.
  const numberOf = (index: number) => rows?.[index] ?? index;
  const indexOf = (row: number) => (rows ? rows.indexOf(row) : row);
  const wordsAt = (index: number) => (index === 0 ? head : (body[index - 1] ?? []));

  const pins = useMemo(() => {
    const byRow = new Map<number, { mark: ViewMark; column: number }[]>();
    const spans: ReturnType<typeof spanOf>[] = [];
    for (const mark of marks?.marks ?? []) {
      const { place } = mark;
      if (place.kind === "cells" && place.sheet !== sheet) continue;
      const from = place.kind === "cells" ? cellAt(place.from) : { row: 0, column: 0 };
      if (place.kind === "cells") spans.push(spanOf({ from, to: cellAt(place.to) }));
      byRow.set(from.row, [...(byRow.get(from.row) ?? []), { mark, column: from.column }]);
    }
    return { byRow, spans };
  }, [marks, sheet]);

  const shown = marks?.shown ?? null;
  useEffect(() => {
    const place = shown?.mark.place;
    if (place?.kind !== "cells" || place.sheet !== sheet) return;
    const { row } = cellAt(place.from);
    const index = rows ? rows.indexOf(row) : row;
    if (index > 0) virtual.scrollToIndex(index - 1, { align: "center" });
  }, [shown, sheet, rows, virtual]);

  const reveal = ({ row, column }: Cell) => {
    const index = indexOf(row);
    if (index > 0) virtual.scrollToIndex(index - 1);
    // The row is drawn once the scroll reached it.
    requestAnimationFrame(() =>
      scroller.current
        ?.querySelector(`[data-cell="${row}:${column}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    );
  };

  const place = picked && placeOf(picked, sheet);
  const stop = () => {
    setPicking(false);
    setPicked(null);
    dragging.current = false;
  };
  const comment = () => {
    if (!marks || !picked || !place) return;
    const span = spanOf(picked);
    const lines: string[] = [];
    for (let row = span.top; row <= span.bottom && lines.length < QUOTED_ROWS; row++) {
      const index = indexOf(row);
      if (index >= 0) {
        const cells = wordsAt(index);
        const taken = Array.from(
          { length: span.right - span.left + 1 },
          (_, at) => cells[span.left + at] ?? "",
        );
        lines.push(taken.join(" | "));
      }
    }
    if (marks.add(lines.join("\n"), place)) stop();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    const cell = cellUnder(event);
    if (!cell) return;
    // The drag picks cells, not their words; the grid still takes the keyboard.
    event.preventDefault();
    scroller.current?.focus({ preventScroll: true });
    dragging.current = true;
    setPicked((now) => ({ from: event.shiftKey && now ? now.from : cell, to: cell }));
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!dragging.current) return;
    if (!(event.buttons & 1)) dragging.current = false;
    const cell = dragging.current ? cellUnder(event) : null;
    if (cell)
      setPicked((now) =>
        now && (now.to.row !== cell.row || now.to.column !== cell.column)
          ? { from: now.from, to: cell }
          : now,
      );
  };
  const onPointerUp = (event: PointerEvent) => {
    dragging.current = false;
    if (event.pointerType !== "touch") return;
    // A finger that scrolled ends in a cancel, never here.
    const cell = cellUnder(event);
    if (!cell) return;
    setPicked((now) => {
      const first = now && now.from.row === now.to.row && now.from.column === now.to.column;
      return { from: first ? now.from : cell, to: cell };
    });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      // Only the picking ends; what the table stands in stays open.
      event.preventDefault();
      event.stopPropagation();
      stop();
      return;
    }
    if (event.key === "Enter" && picked) {
      event.preventDefault();
      comment();
      return;
    }
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const [down, across] = step;
    const at = picked?.to;
    const index = at ? Math.max(0, indexOf(at.row)) + down : 0;
    const to: Cell = {
      row: numberOf(Math.min(body.length, Math.max(0, index))),
      column: Math.min(columns - 1, Math.max(0, (at?.column ?? 0) + (at ? across : 0))),
    };
    setPicked({ from: event.shiftKey && picked ? picked.from : to, to });
    reveal(to);
  };

  const span = picked && spanOf(picked);
  const cellLook = (row: number, column: number) =>
    span && holds(span, row, column)
      ? "bg-accent text-accent-ink"
      : pins.spans.some((each) => holds(each, row, column))
        ? "bg-highlight/45"
        : undefined;
  const cellProps = (row: number, column: number) => ({
    // Scrolled to, a cell stops below the first row, which stays over the others.
    className: cn(CELL, picking && "scroll-mt-8", cellLook(row, column)),
    ...(picking ? { "data-cell": `${row}:${column}` } : {}),
  });
  const pinsOf = (row: number) => {
    const here = pins.byRow.get(row);
    if (!marks || !here) return null;
    return (
      <span role="cell" className="contents">
        {here.map(({ mark, column }, at) => (
          <MarkPin
            key={mark.id}
            mark={mark}
            marks={marks}
            className="top-1"
            style={{ insetInlineStart: `calc(${(column + 1) * COLUMN}rem - ${28 * (at + 1)}px)` }}
          />
        ))}
      </span>
    );
  };

  const first = numberOf(0);
  return (
    <div className="flex flex-col gap-2">
      {marks ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {picking ? (
            <p role="status" className="min-w-0 flex-1 text-footnote text-ink-2">
              {place ? (
                <span className="sr-only">{placeText(place)}</span>
              ) : (
                <>
                  <span className="pointer-coarse:hidden">{t("files.marks.cellsHelp")}</span>
                  <span className="hidden pointer-coarse:inline">
                    {t("files.marks.cellsHelpTouch")}
                  </span>
                </>
              )}
            </p>
          ) : null}
          {place ? (
            <Button
              variant="primary"
              data-action="comment-cells"
              icon={<MessageSquarePlus aria-hidden />}
              onClick={comment}
            >
              {t("files.marks.commentOn", { place: placeText(place) })}
            </Button>
          ) : null}
          <CommentButton
            marks={marks}
            hint={t("files.marks.cellsHint")}
            pressed={picking}
            onPress={() => {
              if (picking) stop();
              else {
                setPicking(true);
                scroller.current?.focus({ preventScroll: true });
              }
            }}
          />
        </div>
      ) : null}
      <div
        ref={scroller}
        {...{ [`data-${kind}`]: "" }}
        tabIndex={0}
        role="table"
        aria-label={label}
        aria-rowcount={body.length + 1}
        aria-colcount={columns}
        {...(picking ? { onPointerDown, onPointerMove, onPointerUp, onKeyDown } : {})}
        className={cn(
          "h-[min(70dvh,640px)] overflow-auto rounded-lg border border-line bg-elevated text-caption tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-focus-ring compact:text-footnote",
          picking && "cursor-cell select-none",
        )}
      >
        {/* The faint fill is translucent, so the white under it keeps scrolled rows from showing. */}
        <div role="rowgroup" className="sticky top-0 z-1 bg-elevated" style={{ width }}>
          <div
            role="row"
            aria-rowindex={1}
            className="relative flex bg-fill-1 font-semibold text-ink-3"
            style={{ height: ROW }}
          >
            {Array.from({ length: columns }, (_, column) => (
              <span key={column} role="columnheader" {...cellProps(first, column)}>
                {head[column] ?? ""}
              </span>
            ))}
            {pinsOf(first)}
          </div>
        </div>
        <div role="rowgroup" className="relative" style={{ width, height: virtual.getTotalSize() }}>
          {virtual.getVirtualItems().map((item) => {
            const row = body[item.index] ?? [];
            const number = numberOf(item.index + 1);
            return (
              <div
                key={item.key}
                role="row"
                aria-rowindex={item.index + 2}
                {...{ [`data-${kind}-row`]: item.index }}
                className="absolute start-0 flex hairline-b"
                style={{ height: ROW, width, transform: `translateY(${item.start}px)` }}
              >
                {Array.from({ length: columns }, (_, column) => (
                  <span key={column} role="cell" title={row[column]} {...cellProps(number, column)}>
                    {row[column] ?? ""}
                  </span>
                ))}
                {pinsOf(number)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function placeOf(picked: Picked, sheet: string | null) {
  const { top, bottom, left, right } = spanOf(picked);
  return {
    kind: "cells" as const,
    sheet,
    from: cellAddress(top, left),
    to: cellAddress(bottom, right),
  };
}
