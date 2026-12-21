import { cn } from "@novogent/ui/lib/utils";
import { createContext, use } from "react";

/**
 * Where a rail row stands: the wide frame's open rail, the same rail folded to its icons, or the
 * phone's menu.
 */
export type RailPlace = "frame" | "folded" | "drawer";

/**
 * Whether the wide frame's rail is folded to its icons, for the rows on it that other components
 * draw: folded, a row keeps its icon, says its name only to assistive technology and as its tooltip.
 */
export const RailFolded = createContext(false);

/** The place of a row the wide frame's rail holds. */
export function useRailPlace(): "frame" | "folded" {
  return use(RailFolded) ? "folded" : "frame";
}

/**
 * A row of the page rail on the frame's black: a round 38 px row (40 px in the phone's menu, 44 px
 * under a finger) with its icon (`RAIL_ICON`) and its name in the rail's quieter ink; folded, a
 * 38 px circle with the icon at its centre, so the current place's lime is a disc.
 */
export function railItem(place: RailPlace = "frame", className?: string): string {
  return cn(
    "pressable flex w-full flex-none items-center gap-3 rounded-full text-start text-ink/78 transition-colors duration-100 hover:bg-fill-2 hover:text-ink data-popup-open:bg-fill-2 pointer-coarse:h-11",
    place === "drawer" ? "h-10 text-subhead" : "h-9.5 text-body",
    place === "folded" ? "size-9.5 self-center justify-center pointer-coarse:size-11" : "px-3",
    className,
  );
}

/**
 * The label over a section of the rail, such as the company's apps: a list's quiet label at the
 * foot of a row's height, so the rail's count of the rows that fit stays true.
 */
export function railLabel(place: RailPlace): string {
  return cn(
    "flex flex-none items-end px-3 pb-1 text-footnote font-medium text-ink-2",
    place === "drawer" ? "h-10" : "h-9.5",
  );
}

/**
 * A page of the open app under its row: a row of the rail's height, so its count of the rows that
 * fit stays true, with its name in line with the app's and in a list's quieter ink.
 */
export function railSubItem(place: RailPlace): string {
  return railItem(place, "ps-10.5 text-ink-2");
}

/**
 * The open app's page the person is on, while the lime stays on the app's row: a list's selected
 * row, as an open Bot's topic is under its row.
 */
export const railSubCurrent = "bg-fill-2 font-medium text-ink";

/**
 * The router's own marking of a rail row's link, kept to its exact address: the rail decides which
 * row is current, and the router would also mark every row whose address the page is under.
 */
export const RAIL_LINK_ACTIVE = { exact: true } as const;

/** A rail row's name: beside its icon, or only for assistive technology on the folded rail. */
export function railName(place: RailPlace, className = "truncate"): string {
  return place === "folded" ? "sr-only" : className;
}

/** A rail row's icon, quieter still than its name. */
export const RAIL_ICON = "size-4.5 flex-none text-ink/60";

/** A count at the end of a rail row: the lime, until the row is the current place. */
export const RAIL_COUNT =
  "ms-auto grid h-5 min-w-5 flex-none place-items-center rounded-full bg-highlight px-1.5 text-caption font-medium text-highlight-ink tabular-nums";

/**
 * The rail's current page: the lime highlight with its dark ink, where the person is; a count on it
 * turns to dark with lime figures, and Chats' unread dot to dark, since white reads poorly on lime.
 */
export const railCurrent =
  "bg-highlight font-medium text-highlight-ink hover:bg-highlight hover:text-highlight-ink data-popup-open:bg-highlight [&_svg]:text-highlight-ink [&_[data-count]]:bg-highlight-ink [&_[data-count]]:text-highlight [&_[data-chats-badge]]:bg-highlight-ink";
