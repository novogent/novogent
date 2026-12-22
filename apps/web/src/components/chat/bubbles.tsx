import { cn } from "@novogent/ui/lib/utils";
import type { ComponentProps } from "react";

/**
 * A Bot's words in a chat or a group: a bubble as wide as its words with a small corner at the top
 * start, white on a phone's grey ground and grey in the white panel beside the list of Bots (the
 * panel's `elevated`).
 */
export const botBubble =
  "w-fit max-w-full rounded-3xl rounded-ss-sm bg-elevated px-3.5 py-2.5 min-w-0";

/**
 * The person's own message in a Bot chat or a group: the ink's bubble with a small corner at the
 * bottom end, outlined while it waits its turn and ringed in danger once it failed.
 */
export function PersonBubble({
  waiting = false,
  failed = false,
  className,
  ...props
}: ComponentProps<"p"> & { waiting?: boolean; failed?: boolean }) {
  return (
    <p
      className={cn(
        "max-w-[min(80vw,36rem)] min-w-0 animate-pop origin-bottom-right rounded-3xl [unicode-bidi:plaintext] rtl:origin-bottom-left rounded-ee-sm px-3.5 py-2.5 text-body break-words whitespace-pre-wrap select-text",
        waiting ? "text-ink ring-[1.5px] ring-ink-3 ring-inset" : "bubble",
        failed && "ring-2 ring-danger ring-offset-2 ring-offset-bg",
        className,
      )}
      {...props}
    />
  );
}
