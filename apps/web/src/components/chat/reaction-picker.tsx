import { quickReactions, reactionRecents } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@novogent/ui/components/popover";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Plus, SmilePlus } from "lucide-react";
import { lazy, Suspense, useRef, useState } from "react";

import { browserStorage } from "@/components/shell/browser";

const EmojiList = lazy(() =>
  import("./emoji-list").then((module) => ({ default: module.EmojiList })),
);

const recents = reactionRecents(browserStorage);

/**
 * The reaction button under a reply: a row of quick reactions (this device's latest, then the
 * defaults) and, behind its last button, every emoji with search and skin tones. Choosing the
 * person's current reaction again takes it off; `onPick` decides that from `mine`.
 */
export function ReactionPicker({
  mine,
  onPick,
}: {
  mine: string | null;
  onPick: (emoji: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [quick, setQuick] = useState(() => quickReactions(recents.read()));
  // The panel stays inside the conversation: every emoji is 384 px tall, and over the chat's
  // header it would cover the header's buttons.
  const trigger = useRef<HTMLButtonElement>(null);
  const [log, setLog] = useState<Element | null>(null);
  const pick = (emoji: string) => {
    setOpen(false);
    if (emoji !== mine) setQuick(quickReactions(recents.remember(emoji)));
    onPick(emoji);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setLog(trigger.current?.closest('[role="log"]') ?? null);
          setAll(false);
          setQuick(quickReactions(recents.read()));
        }
      }}
    >
      <PopoverTrigger
        ref={trigger}
        aria-label={t("chat.actions.react")}
        title={t("chat.actions.react")}
        className={iconButtonVariants({ size: "sm" })}
      >
        <SmilePlus aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        {...(log ? { collisionBoundary: log } : {})}
        aria-label={t("chat.actions.react")}
        className={all ? "w-auto overflow-hidden p-0" : "flex w-auto gap-0.5 rounded-full p-1"}
      >
        {all ? (
          <Suspense
            fallback={
              <div className="grid h-96 w-80 place-items-center text-ink-2">
                <Spinner />
                <span className="sr-only">{t("chat.emoji.loading")}</span>
              </div>
            }
          >
            <EmojiList onPick={pick} />
          </Suspense>
        ) : (
          <>
            {quick.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={emoji === mine}
                onClick={() => pick(emoji)}
                className={cn(
                  iconButtonVariants({ size: "lg" }),
                  "text-title hover:bg-fill-2 aria-pressed:bg-accent-soft",
                )}
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              aria-label={t("chat.actions.allEmoji")}
              title={t("chat.actions.allEmoji")}
              onClick={() => setAll(true)}
              className={iconButtonVariants({ size: "lg" })}
            >
              <Plus aria-hidden />
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
