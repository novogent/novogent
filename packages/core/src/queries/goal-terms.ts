import { useCallback, useState } from "react";

import { goalLine, type GoalTerms } from "../chat/goal-terms.ts";
import type { BotChat } from "../react/use-bot-chat.ts";

/** Sets the chat's goal again with changed terms and has the Bot go on with it at once. */
export function useGoalTerms(chat: Pick<BotChat, "command" | "send">) {
  const [busy, setBusy] = useState(false);
  const { command, send } = chat;
  const save = useCallback(
    async (title: string, terms: GoalTerms) => {
      setBusy(true);
      try {
        const result = await command("goal", goalLine(title, terms));
        // The words that start the work wait behind a reply being written, which they would cut.
        if (result.action === "send") void send(result.text, [], { how: "queue" });
      } finally {
        setBusy(false);
      }
    },
    [command, send],
  );
  return { busy, save };
}
