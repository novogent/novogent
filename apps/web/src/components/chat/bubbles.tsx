import { cn } from "@novogent/ui/lib/utils";
import { hasFormatting } from "@novogent/core";
import { useMemo, type ComponentProps } from "react";

import { Markdown } from "./markdown";
import { MentionText } from "./mention";

/**
 * A Bot's words in a chat or a group: a bubble as wide as its words with a small corner at the top
 * start, white on a phone's grey ground and grey in the white panel beside the list of Bots (the
 * panel's `elevated`).
 */
export const botBubble =
  "w-fit max-w-full rounded-3xl rounded-ss-sm bg-elevated px-3.5 py-2.5 min-w-0";

/**
 * The person's own message in a Bot chat or a group: the ink's bubble with a small corner at the
 * bottom end, outlined while it waits its turn and ringed in danger once it failed. Words written
 * with Markdown are drawn as such; plain words stand exactly as they were typed.
 */
export function PersonBubble({
  waiting = false,
  failed = false,
  className,
  text,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  text: string;
  waiting?: boolean;
  failed?: boolean;
}) {
  const rich = useMemo(() => hasFormatting(text), [text]);
  return (
    <div
      className={cn(
        "max-w-[min(80vw,36rem)] min-w-0 animate-pop origin-bottom-right rounded-3xl [unicode-bidi:plaintext] rtl:origin-bottom-left rounded-ee-sm px-3.5 py-2.5 text-body break-words select-text",
        rich ? "bubble-rich" : "whitespace-pre-wrap",
        waiting ? "text-ink ring-[1.5px] ring-ink-3 ring-inset" : "bubble",
        failed && "ring-2 ring-danger ring-offset-2 ring-offset-bg",
        className,
      )}
      {...props}
    >
      {rich ? <Markdown text={text} /> : <MentionText text={text} />}
    </div>
  );
}
