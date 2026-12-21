import { storedToolCall, type TranscriptPage } from "@novogent/hermes";
import { z } from "zod";

import { scanEndOf, secretAnswerOf } from "../live/mapping";
import { requestCallInputSchema } from "../schemas/secret-requests";
import { topicIdSchema } from "../schemas/topics";
import { scanMark, secretMark } from "./decision-mark";

export const CARD_PAGE_ROWS = 200;

export const cardPage = z.strictObject({
  topic: topicIdSchema.nullable(),
  callId: requestCallInputSchema.shape.callId,
  cursor: z.string().min(1).max(4096).nullable(),
});
const cardRow = z.discriminatedUnion("role", [
  z.strictObject({
    role: z.literal("tool"),
    name: z.enum(["request_secret", "request_scan"]),
    tool_call_id: cardPage.shape.callId,
    row_id: z.number().nullable(),
    timestamp: z.number().nullable(),
    args: z.record(z.string(), z.unknown()),
  }),
  z.strictObject({ role: z.literal("user"), text: z.string() }),
]);

export const cardResult = z.strictObject({
  rows: z.array(cardRow).max(CARD_PAGE_ROWS),
  nextCursor: cardPage.shape.cursor,
});

/** A companion only returns matching requests and their marks. Tool output and message bodies stay on the host. */
export function cardRows(page: TranscriptPage, callId: string): z.infer<typeof cardResult> {
  const rows: z.infer<typeof cardRow>[] = [];
  for (const row of page.rows) {
    const call = storedToolCall(row);
    if (call?.id === callId && (call.name === "request_secret" || call.name === "request_scan")) {
      rows.push({
        role: "tool",
        name: call.name,
        tool_call_id: callId,
        row_id: row.row_id ?? null,
        timestamp: row.timestamp ?? null,
        args: call.args,
      });
      continue;
    }
    const answer = secretAnswerOf(row);
    if (answer?.call === callId) rows.push({ role: "user", text: secretMark(answer) });
    const end = scanEndOf(row);
    if (end?.call === callId) rows.push({ role: "user", text: scanMark(end) });
  }
  return { rows, nextCursor: page.nextCursor };
}
