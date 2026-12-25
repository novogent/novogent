/** What moving things needs of a menu's group; a screen's own fields on it are kept. */
interface Group {
  items: string[];
}

/** Where a page stands in a menu: before another page of a group, or at the group's end. */
export interface MenuSpot {
  group: number;
  before: string | null;
}

/** The layout with only the items in `ids`, since the server refuses one the person cannot open. */
export function knownMenu<G extends Group>(layout: readonly G[], ids: ReadonlySet<string>): G[] {
  return layout.map((group) => ({ ...group, items: group.items.filter((id) => ids.has(id)) }));
}

/**
 * The edited groups with the pages `lacks` names put back, each at the end of the group it was saved
 * in, or of the main one when that group is gone: a client without a page must not unpin it.
 */
export function keepLacked<G extends Group & { key: number }>(
  edited: readonly G[],
  saved: readonly Group[],
  lacks: readonly string[],
): G[] {
  const keys = new Set(edited.map(({ key }) => key));
  return edited.map((group, index) => ({
    ...group,
    items: [
      ...group.items,
      ...saved.flatMap(({ items }, key) =>
        key === group.key || (index === 0 && !keys.has(key))
          ? items.filter((id) => lacks.includes(id))
          : [],
      ),
    ],
  }));
}

/** Puts a page at a spot, or takes it off the menu with `null`; the same layout when nothing moves. */
export function placeMenuPage<G extends Group>(
  layout: readonly G[],
  id: string,
  spot: MenuSpot | null,
): readonly G[] {
  const from = layout.findIndex((group) => group.items.includes(id));
  if (!spot) return from < 0 ? layout : layout.map((group) => without(group, id));
  const target = layout[spot.group];
  if (!target) return layout;
  const found = spot.before === null ? -1 : target.items.indexOf(spot.before);
  const ahead = found < 0 ? target.items : target.items.slice(0, found);
  const at = ahead.filter((item) => item !== id).length;
  if (from === spot.group && target.items.indexOf(id) === at) return layout;
  return layout.map((group, index) => {
    const rest = without(group, id);
    return index === spot.group ? { ...rest, items: rest.items.toSpliced(at, 0, id) } : rest;
  });
}

function without<G extends Group>(group: G, id: string): G {
  return group.items.includes(id)
    ? { ...group, items: group.items.filter((item) => item !== id) }
    : group;
}

/** Moves a named group before the one at `before`. The first group is the main menu and stays. */
export function placeMenuGroup<G extends Group>(
  layout: readonly G[],
  from: number,
  before: number,
): readonly G[] {
  const group = layout[from];
  if (!group || from < 1 || before < 1 || before === from || before === from + 1) return layout;
  return layout.toSpliced(from, 1).toSpliced(before > from ? before - 1 : before, 0, group);
}

/** The spot one step up or down from a page, into the next group at an end; null when it has none. */
export function menuStep(
  layout: readonly Group[],
  id: string,
  step: "up" | "down",
): MenuSpot | null {
  const group = layout.findIndex((each) => each.items.includes(id));
  const items = layout[group]?.items ?? [];
  const at = items.indexOf(id);
  if (at < 0) return null;
  if (step === "up") {
    if (at > 0) return { group, before: items[at - 1] ?? null };
    return group > 0 ? { group: group - 1, before: null } : null;
  }
  if (at < items.length - 1) return { group, before: items[at + 2] ?? null };
  const next = layout[group + 1];
  return next ? { group: group + 1, before: next.items[0] ?? null } : null;
}
