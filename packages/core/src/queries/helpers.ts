import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, useSyncExternalStore } from "react";

import { helperBusy, helperOut, helperRef, stepOf, type Helper } from "../index.ts";
import { useApi } from "./api.ts";

/** The chat whose Bot sent the helpers off. */
export interface HelperChat {
  botId: string;
  topic: string | null;
}

/** How often an open row looks for what a helper at work did since. */
const LOOK_MS = 3_000;

/** What a helper did, step by step, read only while its row is open. */
export function useHelperSteps(chat: HelperChat, helper: Helper, open: boolean) {
  const { orpc } = useApi();
  const ref = helperRef(helper);
  const query = useQuery({
    ...orpc.bots.helperSteps.queryOptions({
      input: { ...chat, helper: ref ?? { id: helper.id } },
    }),
    enabled: open && ref !== null,
    // One that has ended is read once more, for the steps it took last.
    refetchInterval: ({ state }) => (helperBusy(helper) || state.data?.running ? LOOK_MS : false),
    meta: { ownErrorState: true },
  });
  const { data } = query;
  const steps = useMemo(() => data?.steps.map(stepOf) ?? [], [data]);
  return {
    steps,
    more: data?.more ?? false,
    loading: ref !== null && query.isPending,
    failed: query.isError && !data,
    /** Hermes keeps nothing of it any more. */
    gone: ref === null || (data === null && !helperOut(helper)),
    retry: () => void query.refetch(),
  };
}

type Outcome = "taken" | "late" | "failed";
interface Note {
  text: string;
  outcome: Outcome | null;
}
const EMPTY: Note = { text: "", outcome: null };

// Words typed for a helper outlive its row: it moves into the chat's history when the helper is back.
const notes = new Map<string, Note>();
const listeners = new Set<() => void>();
const keyOf = (helper: Helper) => (helper.batch ? `${helper.batch}#${helper.index}` : helper.id);
function put(key: string, note: Note): void {
  if (!note.text && !note.outcome) notes.delete(key);
  else notes.set(key, note);
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether words for this helper were typed and never reached it. */
export const hasHelperNote = (helper: Helper): boolean => Boolean(notes.get(keyOf(helper))?.text);

/** What the person tells one helper while it works; the words stay until the helper took them. */
export function useTellHelper(chat: HelperChat, helper: Helper) {
  const { client } = useApi();
  const key = keyOf(helper);
  const note = useSyncExternalStore(
    subscribe,
    () => notes.get(key) ?? EMPTY,
    () => EMPTY,
  );
  const [sending, setSending] = useState(false);
  const out = helperOut(helper);
  const send = async () => {
    const text = note.text.trim();
    if (!text || sending || !out) return;
    setSending(true);
    try {
      const { taken } = await client.bots.tellHelper({ ...chat, helperId: helper.id, text });
      put(key, taken ? { text: "", outcome: "taken" } : { text: note.text, outcome: "late" });
    } catch {
      put(key, { text: note.text, outcome: "failed" });
    } finally {
      setSending(false);
    }
  };
  return {
    text: note.text,
    write: (text: string) => put(key, { text, outcome: null }),
    /** What became of the last words; words left standing when the helper ends came too late. */
    outcome: !out && note.text ? ("late" as const) : note.outcome,
    sending,
    send: () => void send(),
    /** Only a helper at work reads anything. */
    open: helper.status === "running" || note.text !== "",
    ended: !out,
  };
}
