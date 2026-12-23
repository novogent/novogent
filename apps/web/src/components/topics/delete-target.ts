import type { Topic } from "@novogent/api/schemas/topics";
import { useSyncExternalStore } from "react";

// The topic about to be deleted. The question stands in the shell, like a topic's icon sheet,
// because the menu that asks it closes first.

interface DeleteTarget {
  botId: string;
  topic: Topic;
}

let target: DeleteTarget | null = null;
const listeners = new Set<() => void>();

/** Asks once whether the topic goes for good; null closes the question. */
export function askTopicDelete(next: DeleteTarget | null): void {
  target = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useDeleteTarget = (): DeleteTarget | null =>
  useSyncExternalStore(subscribe, () => target);
