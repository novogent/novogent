import type { RingingCall } from "@novogent/api/schemas/calls";
import { useEffect, useRef, useSyncExternalStore } from "react";

/*
 * What the ringing screen and the chat's call tell each other: they sit in different parts of the
 * app frame, and the chat may open only after the answer.
 */

let answered: RingingCall | null = null;
let talking = 0;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A conversation that does not open in this time must not start the call when it is visited later. */
const OPENS_WITHIN_MS = 60_000;

/** This tab answered `call`: its conversation starts it once it is open. */
export function putAnswered(call: RingingCall): void {
  answered = call;
  tell();
  setTimeout(() => {
    if (answered !== call) return;
    answered = null;
    tell();
  }, OPENS_WITHIN_MS);
}

/** Starts the answered call of this conversation, once, when the conversation is `ready`. */
export function useAnsweredCall(
  botId: string,
  topic: string | null,
  ready: boolean,
  start: (call: RingingCall) => void,
): void {
  const call = useSyncExternalStore(
    subscribe,
    () => answered,
    () => null,
  );
  const latest = useRef(start);
  latest.current = start;
  useEffect(() => {
    if (!ready || !call || call !== answered) return;
    if (call.botId !== botId || call.topic !== topic) return;
    answered = null;
    tell();
    latest.current(call);
  }, [call, ready, botId, topic]);
}

/** Says that the person talks with a Bot in this tab while `on`. */
export function useTalking(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    talking += 1;
    tell();
    return () => {
      talking -= 1;
      tell();
    };
  }, [on]);
}

/** Whether the person talks with a Bot in this tab. */
export const useIsTalking = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => talking > 0,
    () => false,
  );
