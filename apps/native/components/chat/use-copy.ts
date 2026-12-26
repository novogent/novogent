import { useCopied } from "@novogent/core/queries";
import { setStringAsync } from "expo-clipboard";

const write = (text: string) => setStringAsync(text);

/** Puts text on the phone's clipboard; `copied` is true for a moment after it worked. */
export const useCopy = (failed?: string) => useCopied(write, failed);
