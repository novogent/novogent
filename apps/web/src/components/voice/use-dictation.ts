import { useDictation as useSharedDictation } from "@novogent/core/queries";

import { useShell } from "@/components/shell/shell-context";
import { usePageHold } from "@/lib/page-hold";

import { webVoice } from "./platform";

/** Dictation through the browser's microphone; the page stays open while it records. */
export function useDictation(
  options: Pick<
    Parameters<typeof useSharedDictation>[0],
    "botId" | "topic" | "audience" | "onText"
  >,
) {
  const language = useShell().speechLanguage.spoken;
  const dictation = useSharedDictation({ ...options, platform: webVoice, language });
  usePageHold(dictation.active);
  return dictation;
}
