import type { CallNote, CallWhy, RingingCall } from "@novogent/api/schemas/calls";
import { inQuietHours } from "@novogent/api/schemas/notifications";

import type { DesktopNote, NoteChoices } from "./desktop.ts";
import { clip, inSentences, NOTE_TITLE_MAX, noteText, type NoteTranslate } from "./notes.ts";

/** The strings a call is told with, beside the notes'. */
export type CallKey =
  | "call.incoming.heading"
  | "call.incoming.answer"
  | "call.incoming.decline"
  | "call.incoming.hidden"
  | "call.why.question"
  | "call.why.questionText"
  | "call.why.decision"
  | "call.why.review"
  | "call.why.takeover"
  | "call.why.replyFailed"
  | "call.why.routineFailed"
  | "call.why.budget";

export type CallTranslate = (key: CallKey, values?: Record<string, string | number>) => string;

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Why the Bot calls, in its own words, as sentences: two for a call on its own judgment. */
export function callReason(why: CallWhy, t: CallTranslate): string[] {
  switch (why.kind) {
    case "asked":
      return [oneLine(why.text)];
    case "own":
      return [oneLine(why.text), oneLine(why.ifWaits)];
    case "question":
      return [
        why.text ? t("call.why.questionText", { text: oneLine(why.text) }) : t("call.why.question"),
      ];
    case "decision":
      return [t("call.why.decision", { title: oneLine(why.title) })];
    case "review":
      return [t("call.why.review", { title: oneLine(why.title) })];
    case "takeover":
      return [t("call.why.takeover", { step: oneLine(why.step) })];
    case "replyFailed":
      return [t("call.why.replyFailed")];
    case "routineFailed":
      return [t("call.why.routineFailed", { routine: oneLine(why.routine) })];
    case "budget":
      return [t("call.why.budget")];
  }
}

/** A ringing call as the desktop app's native note shows it. */
export interface DesktopRing {
  id: string;
  botId: string;
  topic: string | null;
  title: string;
  body: string;
  answer: string;
  decline: string;
  /** Another place plays the tone. */
  silent: boolean;
}

/** The native note of a ringing call; hidden content keeps the reason off it. */
export function desktopRing(call: RingingCall, t: CallTranslate, silent: boolean): DesktopRing {
  return {
    id: call.id,
    botId: call.botId,
    topic: call.topic,
    title: clip(t("call.incoming.heading", { name: oneLine(call.botName) }), NOTE_TITLE_MAX),
    body: call.hideContent
      ? t("call.incoming.hidden")
      : clip(inSentences(callReason(call.why, t)), 240),
    answer: t("call.incoming.answer"),
    decline: t("call.incoming.decline"),
    silent,
  };
}

/** The desktop app's note of a call nobody took, or one that never rang. */
export function desktopCallNote(
  note: CallNote,
  choices: NoteChoices,
  t: NoteTranslate,
): DesktopNote | null {
  const { id, topic, ...call } = note;
  const { botId } = call;
  const said = noteText({ kind: "call", forUser: "", ...call }, t, {
    hideContent: choices.hideContent,
  });
  const notAsked = said?.actions?.[0]?.label;
  return (
    said && {
      botId,
      topic,
      eventId: `call:${id}`,
      title: said.title,
      body: said.body,
      silent: inQuietHours(choices.quietHours, Date.now()),
      ...(notAsked ? { notAsked } : {}),
    }
  );
}
