import { placeMenuGroup, placeMenuPage, type MenuSpot } from "@novogent/core";
import { cn } from "@novogent/ui/lib/utils";
import type { ReactNode } from "react";
import { z } from "zod";

import { DragArea, useDragItem, useDropPlace, type Dragging } from "@/lib/drag";

// The person's menu moved by dragging, on the rail itself and in its editor: a page to any place of
// any group, out of More or back into it, and a group among the groups. A line shows where the
// dragged one lands; nothing else moves until then, so a full rail never reflows under the pointer.
// The editor's row menus do the same for the keyboard and a single tap (WCAG 2.5.7).

const PAGE = "page";
const GROUP = "group";

const placeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("page"), group: z.number(), before: z.string().nullable() }),
  z.object({ kind: z.literal("group"), before: z.number() }),
  z.object({ kind: z.literal("more") }),
  z.object({ kind: z.literal("new") }),
]);
/** Where a drop lands: a page's spot, before a group, More, or a group made for it. */
type MenuPlace = z.infer<typeof placeSchema>;

const movedSchema = z.union([z.object({ page: z.string() }), z.object({ group: z.number() })]);
/** What was dragged: a page by its id, or a group by its place. */
export type MenuMoved = z.infer<typeof movedSchema>;

const pageOf = (item: Dragging | null) => {
  const moved = movedSchema.safeParse(item?.data);
  return moved.success && "page" in moved.data ? moved.data.page : null;
};

/** The layout after a drop; the same one when the drop changes nothing. */
export function dropOnMenu<G extends { items: string[] }>(
  layout: readonly G[],
  moved: MenuMoved,
  place: MenuPlace,
): readonly G[] {
  if ("group" in moved)
    return place.kind === "group" ? placeMenuGroup(layout, moved.group, place.before) : layout;
  if (place.kind === "page") return placeMenuPage(layout, moved.page, place);
  return place.kind === "more" ? placeMenuPage(layout, moved.page, null) : layout;
}

/** Lets the menu's pages and groups inside be dragged; `onMove` gets each drop on one of its places. */
export function MenuDrag({
  onMove,
  onActive,
  children,
}: {
  onMove: (moved: MenuMoved, place: MenuPlace) => void;
  onActive?: (active: boolean) => void;
  children: ReactNode;
}) {
  return (
    <DragArea
      landing="cut"
      onActive={onActive}
      onDrop={(drop) => {
        const moved = movedSchema.safeParse(drop.data);
        const place = placeSchema.safeParse(drop.target?.data);
        if (moved.success && place.success) onMove(moved.data, place.data);
      }}
    >
      {children}
    </DragArea>
  );
}

/** A page of the menu or of More, dragged as a whole. */
export function usePageDrag<E extends HTMLElement>(id: string, disabled = false) {
  return useDragItem<E>({ id: `page:${id}`, type: PAGE, data: { page: id }, disabled });
}

/** A named group, dragged by its label, or by its grip where the label is a field. */
export function useGroupDrag<E extends HTMLElement>(
  index: number,
  { disabled = false, grip = false }: { disabled?: boolean; grip?: boolean } = {},
) {
  return useDragItem<E>({
    id: `group:${index}`,
    type: GROUP,
    data: { group: index },
    disabled,
    grip,
  });
}

/** What a dragged item wears while it is off the menu. */
export const MENU_LIFTED = "bg-elevated shadow-float";

const AREA = { top: "top-0 h-1/2", bottom: "bottom-0 h-1/2", all: "inset-y-0" };

/** One drop area over its positioned parent, with the line where the drop would land. */
function DropLine({
  id,
  place,
  type,
  area,
  edge,
  only,
}: {
  id: string;
  place: MenuPlace;
  type: string;
  area: keyof typeof AREA;
  edge: "top" | "bottom";
  /** Which pages may land here; all of them without it. */
  only?: (page: string) => boolean;
}) {
  const { ref, over } = useDropPlace({
    id,
    data: place,
    accept: (item) => {
      if (item.type !== type) return false;
      const page = pageOf(item);
      return !only || page === null || only(page);
    },
  });
  return (
    <span
      ref={ref}
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 z-10", AREA[area])}
    >
      {over ? (
        <span
          data-drop-line
          className={cn(
            "absolute inset-x-2 flex h-0.5 items-center rounded-full bg-focus-ring motion-safe:animate-fade",
            edge === "top" ? "-top-px" : "-bottom-px",
          )}
        >
          <span className="size-2 -translate-x-1 rounded-full bg-focus-ring" />
        </span>
      ) : null}
    </span>
  );
}

/** Over a page's row: its upper half takes a page before it, its lower half after it. */
export function PageDrops({
  id,
  group,
  next,
  only,
}: {
  id: string;
  group: number;
  /** The page after it in the group, null for the last. */
  next: string | null;
  /** Which pages may land after it. */
  only?: (page: string) => boolean;
}) {
  return (
    <>
      <DropLine
        id={`${id}:top`}
        type={PAGE}
        place={{ kind: "page", group, before: id }}
        area="top"
        edge="top"
      />
      <DropLine
        id={`${id}:bottom`}
        type={PAGE}
        place={{ kind: "page", group, before: next }}
        area="bottom"
        edge="bottom"
        only={only}
      />
    </>
  );
}

/** Over a group's head, or the words of an empty one: takes a page as the group's first. */
export function FirstDrop({ id, group, before }: { id: string } & MenuSpot) {
  return (
    <DropLine
      id={`first:${id}`}
      type={PAGE}
      place={{ kind: "page", group, before }}
      area="all"
      edge="bottom"
    />
  );
}

/** Over a whole group: takes another group before or after it, and only after the main menu. */
export function GroupDrops({ index }: { index: number }) {
  return (
    <>
      {index > 0 ? (
        <DropLine
          id={`group:${index}:top`}
          type={GROUP}
          place={{ kind: "group", before: index }}
          area="top"
          edge="top"
        />
      ) : null}
      <DropLine
        id={`group:${index}:bottom`}
        type={GROUP}
        place={{ kind: "group", before: index + 1 }}
        area={index > 0 ? "bottom" : "all"}
        edge="bottom"
      />
    </>
  );
}

/** A place that takes a page as a whole: More, which hides it, or a group made for it. */
export function usePagePlace(
  kind: "more" | "new",
  only?: (page: string) => boolean,
  id: string = kind,
) {
  return useDropPlace({
    id,
    data: { kind },
    accept: (item) => {
      const page = pageOf(item);
      return page !== null && (!only || only(page));
    },
  });
}
