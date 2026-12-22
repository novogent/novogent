import type { Topic } from "@novogent/api/schemas/topics";
import { useSyncExternalStore } from "react";

// The topic whose icon is being chosen. The sheet stands in the shell, because the menus that ask
// for it close, and the Topics panel with them, as the sheet takes the focus.

interface IconTarget {
  botId: string;
  topic: Topic;
}

let target: IconTarget | null = null;
const listeners = new Set<() => void>();

/** Opens the sheet for a topic's icon; null closes it. */
export function chooseTopicIcon(next: IconTarget | null): void {
  target = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useIconTarget = (): IconTarget | null => useSyncExternalStore(subscribe, () => target);
