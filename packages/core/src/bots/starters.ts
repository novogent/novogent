import { STARTERS_MAX, type Starter } from "@novogent/api/schemas/starters";

const BLANK: Starter = { label: "", message: "" };

/** The starters as the editor shows them: always as many rows as a Bot may have. */
export const starterRows = (starters: readonly Starter[]): Starter[] =>
  Array.from({ length: STARTERS_MAX }, (_, row) => starters[row] ?? BLANK);

/** The rows with a part of one written. What a starter needs stays with it until it is emptied. */
export const editStarter = (
  starters: readonly Starter[],
  row: number,
  change: Partial<Pick<Starter, "label" | "message">>,
): Starter[] =>
  starterRows(starters).map((starter, at) => {
    if (at !== row) return starter;
    const next = { ...starter, ...change };
    return next.label || next.message ? next : BLANK;
  });

/** Whether only one of its two parts is written, so nobody sees it yet. */
export const halfWritten = ({ label, message }: Starter): boolean =>
  (label.trim() === "") !== (message.trim() === "");
