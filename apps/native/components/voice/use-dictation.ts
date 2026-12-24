import { useDictation as useSharedDictation } from "@novogent/core/queries";

import { useShell } from "@/components/shell/shell-context";
import { useVoicePlatform } from "@/lib/audio";
import { useUploadClient } from "@/lib/upload";

/** Speech into the composer from the phone's microphone, in the language the person speaks. */
export function useDictation(options: {
  botId: string;
  topic: string | null;
  audience: string | null;
  onText: (text: string) => void;
}) {
  const { spoken } = useShell();
  return useSharedDictation({
    ...options,
    platform: useVoicePlatform(),
    language: spoken,
    client: useUploadClient(),
  });
}
