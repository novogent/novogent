import { createForgetQueue, type ForgetQueue } from "@novogent/core";
import { ORPCError } from "@orpc/client";
import { toast } from "sonner";

import { client, orpc, queryClient } from "@/utils/orpc";

/** The longest a forget waits; its toast normally closes, and releases it, well before. */
const LONGEST_WAIT_MS = 5 * 60_000;

/** How long the undo toast stays when nothing pauses it. */
export const UNDO_TOAST_MS = 7000;

interface Words {
  failed: string;
  changed: string;
}

interface BotQueue {
  queue: ForgetQueue;
  words: Words;
}

// One queue per Bot for the whole app, so a forget still lands after its page closes.
const queues = new Map<string, BotQueue>();

/**
 * The Bot's forget queue. `words` are the failure messages in the reader's language, refreshed
 * on every call so a failure after a language change still reads right.
 */
export function forgetQueueFor(botId: string, words: Words): ForgetQueue {
  let entry = queues.get(botId);
  if (!entry) {
    const listKey = orpc.memory.list.queryKey({ input: { botId } });
    const created: BotQueue = {
      words,
      queue: createForgetQueue({
        delayMs: LONGEST_WAIT_MS,
        commit: async (id) => {
          try {
            await client.memory.forget({ botId, id });
          } finally {
            await queryClient.invalidateQueries({ queryKey: listKey });
          }
        },
        onFailed: (_id, error) => {
          const changed = error instanceof ORPCError && error.code === "MEMORY_CHANGED";
          toast.error(changed ? created.words.changed : created.words.failed);
        },
      }),
    };
    entry = created;
    queues.set(botId, entry);
  }
  entry.words = words;
  return entry.queue;
}

// A page that goes away sends what it holds back rather than keep it from Hermes for good.
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    for (const { queue } of queues.values()) void queue.flush();
  });
}
