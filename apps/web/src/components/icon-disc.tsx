import type { LucideIcon } from "lucide-react";

/** A part's mark at a row's start: its icon on a small grey disc. */
export function IconDisc({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-fill-1">
      <Icon className="size-4.5 text-ink-2" strokeWidth={1.8} />
    </span>
  );
}
