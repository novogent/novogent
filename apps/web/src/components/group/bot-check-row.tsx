import type { Bot } from "@novogent/api/schemas/bots";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import { Check } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";

/** One Bot in the list a group's Bots are picked from, with a round check and why it is locked. */
export function BotCheckRow({
  bot,
  machine,
  on,
  locked,
  reason,
  last,
  onToggle,
}: {
  bot: Bot;
  machine: MachineText | undefined;
  on: boolean;
  locked: boolean;
  reason: string | null;
  last: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <label
        className={cn(
          "relative flex min-h-13 cursor-pointer items-center gap-3 px-4 py-2 transition-opacity select-none hover:bg-fill-1 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring",
          locked && "cursor-default",
          locked && !reason && "opacity-40",
        )}
      >
        <input
          type="checkbox"
          className="peer sr-only"
          checked={on}
          disabled={locked}
          onChange={onToggle}
          data-member={bot.id}
        />
        <BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />
        <span
          className={cn(
            "-my-2 flex min-w-0 flex-1 flex-col justify-center self-stretch py-2",
            !last && "hairline-b",
          )}
        >
          <span className="truncate text-body font-medium">{bot.name}</span>
          <MachineLabel machine={machine} />
          {machine?.status ? (
            <MachineStatus machine={machine} />
          ) : reason ? (
            <span className="text-footnote text-ink-2">{reason}</span>
          ) : bot.description ? (
            <span className="truncate text-footnote text-ink-2">{bot.description}</span>
          ) : null}
        </span>
        <span
          aria-hidden
          className={cn(
            "grid size-6 flex-none place-items-center rounded-full transition-colors",
            on ? "bg-accent text-accent-ink" : "ring-[1.5px] ring-line-strong ring-inset",
          )}
        >
          {on ? <Check className="size-4" strokeWidth={2.75} /> : null}
        </span>
      </label>
    </li>
  );
}
