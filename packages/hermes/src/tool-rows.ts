import { z } from "zod";

import type { TranscriptRow } from "./schemas";

const bridgedCall = z.object({
  calls: z
    .array(z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()).nullish() }))
    .length(1),
});

/** A tool call as a chat's stored transcript keeps it: its call id, the tool and its arguments. */
export interface StoredToolCall {
  /** Hermes's id for the call, the one its live step carried; null on a row stored without one. */
  id: string | null;
  name: string;
  args: Record<string, unknown>;
}

/**
 * The tool call a stored row holds; null for a row that is not a tool's. Hermes stores a call it
 * ran through its `tool_call` bridge as the bridge's row, and the call is the one inside it.
 */
export function storedToolCall(row: TranscriptRow): StoredToolCall | null {
  if (row.role !== "tool" || !row.name) return null;
  const id = row.tool_call_id ?? null;
  if (row.name === "tool_call") {
    const bridged = bridgedCall.safeParse(row.args);
    const call = bridged.success ? bridged.data.calls[0] : undefined;
    if (call) return { id, name: call.name, args: call.arguments ?? {} };
  }
  return { id, name: row.name, args: row.args ?? {} };
}
