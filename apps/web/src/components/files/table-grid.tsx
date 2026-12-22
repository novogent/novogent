import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef } from "react";

const ROW = 32;
const CELL = "w-40 flex-none truncate px-2.5 leading-8";

/**
 * Rows of a table file under a sticky first row, scrolled in a window: only the rows in view are
 * drawn. `kind` names the data attributes a test finds the table and its rows by.
 */
export function TableGrid({
  head,
  body,
  kind,
  label,
}: {
  head: readonly string[];
  body: readonly (readonly string[])[];
  kind: "csv" | "sheet";
  label: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const columns = Math.max(head.length, ...body.slice(0, 50).map((row) => row.length), 1);
  const virtual = useVirtualizer({
    count: body.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    overscan: 12,
  });
  const width = `${columns * 10}rem`;
  return (
    <div
      ref={scroller}
      {...{ [`data-${kind}`]: "" }}
      tabIndex={0}
      role="table"
      aria-label={label}
      aria-rowcount={body.length + 1}
      aria-colcount={columns}
      className="h-[min(70dvh,640px)] overflow-auto rounded-lg border border-line bg-elevated text-caption tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-focus-ring compact:text-footnote"
    >
      {/* The faint fill is translucent, so the white under it keeps scrolled rows from showing. */}
      <div role="rowgroup" className="sticky top-0 z-1 bg-elevated" style={{ width }}>
        <div
          role="row"
          aria-rowindex={1}
          className="flex bg-fill-1 font-semibold text-ink-3"
          style={{ height: ROW }}
        >
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} role="columnheader" className={CELL}>
              {head[column] ?? ""}
            </span>
          ))}
        </div>
      </div>
      <div role="rowgroup" className="relative" style={{ width, height: virtual.getTotalSize() }}>
        {virtual.getVirtualItems().map((item) => {
          const row = body[item.index] ?? [];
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
                <span key={column} role="cell" title={row[column]} className={CELL}>
                  {row[column] ?? ""}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
