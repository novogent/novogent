import { pagePartSchema, type PagePart } from "@novogent/api/schemas/file-marks";

export type { PagePart };

// Pointing at a part of a page a Bot made (ADR-025, ADR-028): the host asks the frame to let the
// person choose, and the frame answers with the part. The page's own code runs in that same frame and
// can send the same answers, so a part is only a claim of the page: it is heard while the person
// points, shown to them, and becomes a comment when they press Novogent's own button.

/** What the host tells the frame. `show` brings a part into view and outlines it for a moment. */
export type PointCommand =
  | {
      type: "novogent:point";
      do: "on" | "off" | PointMove;
    }
  | { type: "novogent:point"; do: "show"; selector: string };
/** From the chosen part to the one around it, the one inside it or the one beside it. */
export type PointMove = "larger" | "smaller" | "previous" | "next";

/** What the frame answers: whether it lets the person point, and the part they chose. */
export type PointReport =
  | { type: "novogent:pointing"; on: boolean }
  | { type: "novogent:pointed"; part: PagePart };

/** The report in a message of a frame, or null for one the picker does not send. */
export function readPoint(message: Record<string, unknown>): PointReport | null {
  if (message.type === "novogent:pointing")
    return typeof message.on === "boolean" ? { type: message.type, on: message.on } : null;
  if (message.type !== "novogent:pointed") return null;
  const part = pagePartSchema.safeParse(message.part);
  return part.success ? { type: message.type, part: part.data } : null;
}

/**
 * Where pointing stands: `asking` until the frame answers, `silent` when it did not, as a page whose
 * own code broke the script Novogent put into it.
 */
export interface PointState {
  mode: "off" | "asking" | "on" | "silent";
  part: PagePart | null;
}
export const NOT_POINTING: PointState = { mode: "off", part: null };

/** `state` after the frame said `report`: only an asked frame turns it on, and only an open one chooses. */
export function pointed(state: PointState, report: PointReport): PointState {
  if (report.type === "novogent:pointed")
    return state.mode === "on" ? { mode: "on", part: report.part } : state;
  if (!report.on) return state.mode === "on" ? NOT_POINTING : state;
  return state.mode === "asking" ? { mode: "on", part: null } : state;
}
