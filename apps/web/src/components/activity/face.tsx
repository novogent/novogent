import { hueForBot } from "@novogent/tokens";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";

/** A Bot's still face in a list of what happened, in its own colour. */
export function StillFace({ botId, size }: { botId: string; size: number }) {
  const bot = useShell().roster.rows.find(({ id }) => id === botId)?.bot;
  return <BotFace botId={botId} hue={bot ? hueForBot(bot) : undefined} size={size} still />;
}
