import type { BotChoice } from "@novogent/core/queries";
import { hueForBot } from "@novogent/tokens";

import { BotFace } from "@/components/bot-face";

import { CheckRow } from "./check-row";

/** One Bot in the list a group's Bots are picked from, with a round check and why it is locked. */
export function BotCheckRow({
  bot,
  machine,
  on,
  locked,
  reason,
  busy = false,
  onToggle,
}: BotChoice & { busy?: boolean; onToggle: () => void }) {
  return (
    <CheckRow
      testID={`member-${bot.id}`}
      art={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
      name={bot.name}
      lines={[machine?.label, machine?.status ?? reason ?? bot.description]}
      on={on}
      disabled={locked || busy}
      faded={locked && !reason}
      onToggle={onToggle}
    />
  );
}
