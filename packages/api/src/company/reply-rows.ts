import type { HistoryItem } from "../schemas/chat";

type Message = Extract<HistoryItem, { kind: "message" }>;

/**
 * Adds to the Bot's replies on a history page what the server kept of them: `read` finds the kept
 * rows for the replies' rows, `mark` says what one adds.
 */
export async function onReplies<Row extends { rowId: number }>(
  items: readonly HistoryItem[],
  read: (rowIds: number[]) => Promise<Row[]>,
  mark: (row: Row) => Partial<Message>,
): Promise<HistoryItem[]> {
  const rowOf = (item: HistoryItem) =>
    item.kind === "message" && item.role === "assistant" ? item.rowId : null;
  const rowIds = items.flatMap((item) => rowOf(item) ?? []);
  const rows = rowIds.length ? await read(rowIds) : [];
  if (rows.length === 0) return [...items];
  const byRow = new Map(rows.map((row) => [row.rowId, row]));
  return items.map((item) => {
    const row = byRow.get(rowOf(item) ?? -1);
    return row && item.kind === "message" ? { ...item, ...mark(row) } : item;
  });
}
