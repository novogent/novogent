import { IconButton } from "@novogent/ui/components/button";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { PickMark } from "@/components/pick-mark";

/**
 * The bar over a list while things in it are picked: how many, all or none, and in `children` what
 * can be done to them at once.
 */
export function SelectionToolbar({
  label,
  allLabel,
  clearLabel,
  count,
  total,
  words,
  onAll,
  onClear,
  children,
}: {
  label: string;
  allLabel: string;
  clearLabel: string;
  count: number;
  /** How many the list shows, which "all" picks. */
  total: number;
  /** "3 selected". */
  words: string;
  onAll: (all: boolean) => void;
  onClear: () => void;
  children: ReactNode;
}) {
  const all = total > 0 && count >= total;
  return (
    <div
      role="toolbar"
      aria-label={label}
      data-selection-bar
      className="sticky top-[calc(var(--ng-page-top)+3.5rem)] z-10 flex min-h-11 flex-wrap items-center gap-1 rounded-xl bg-elevated py-1 ps-1.5 pe-1 shadow-float"
    >
      <PickMark
        label={allLabel}
        checked={all}
        mixed={!all && count > 0}
        onChange={onAll}
        data-pick-all=""
      />
      <p role="status" className="me-auto px-1 text-subhead font-semibold tabular-nums">
        {words}
      </p>
      {children}
      <IconButton label={clearLabel} size="sm" data-action="clear-picked" onClick={onClear}>
        <X aria-hidden />
      </IconButton>
    </div>
  );
}
