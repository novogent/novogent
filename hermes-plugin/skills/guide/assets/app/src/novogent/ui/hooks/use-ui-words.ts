// Novogent's own, copied from packages/ui/src/hooks/use-ui-words.ts by `pnpm app-kit`.
import { createContext, useContext } from "react";

/** The words the shared controls say themselves, in the person's language. */
export interface UiWords {
  /** A list's search field, its name and placeholder. */
  search: string;
  /** What a searched list says when nothing in it matches `query`. */
  noMatch: (query: string) => string;
}

/** Set once by the app around everything it renders, from its translations. */
export const UiWordsContext = createContext<UiWords | null>(null);

export function useUiWords(): UiWords {
  const words = useContext(UiWordsContext);
  if (!words) throw new Error("A shared control is rendered outside UiWordsContext");
  return words;
}
