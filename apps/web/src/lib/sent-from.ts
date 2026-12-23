import type { MarkMessage } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useCallback } from "react";
import { toast } from "sonner";

/** A message leaves without its mark rather than wait longer for one. */
const WAIT_MS = 1_000;
/** The Bots whose person was told that a message went without this computer. */
const told = new Set<string>();

/**
 * Names this computer in one message to exactly this Bot and conversation, in the desktop app; adds
 * nothing in a browser. Call it as the answer to the press that sends. It never rejects, because a
 * message goes with or without it.
 */
export function useSentFrom(): MarkMessage {
  const { t } = useTranslation();
  return useCallback(
    async ({ botId, topic }) => {
      const bridge = window.novogentDesktop;
      if (!bridge?.markMessage) return {};
      const mark = await Promise.race([
        bridge.markMessage({ botId, topic }).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_MS)),
      ]);
      if (!mark) return {};
      if (!("missed" in mark)) return { from: mark };
      // A screen reader presses Send without a key or a click that reaches the app.
      if (!told.has(botId)) toast(t("chat.withoutComputer"));
      told.add(botId);
      return {};
    },
    [t],
  );
}
