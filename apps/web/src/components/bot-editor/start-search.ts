/**
 * The Bot editor's `start` search value: the ready-made Bot it opened from, or "scratch"; without
 * it the grid of them shows. A plain check, as the route keeps it in the first load.
 */
export function startSearch(search: Record<string, unknown>): { start?: string } {
  return {
    start: typeof search.start === "string" && search.start.length <= 32 ? search.start : undefined,
  };
}
