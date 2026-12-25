import type { Bot } from "@novogent/api/schemas/bots";
import { markedFileKey, type FileMark, type MarkedFile } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, type ReactNode } from "react";

import { useQuotes } from "@/components/chat/quotes";
import { useWide } from "@/components/shell/browser";
import { useDraft } from "@/lib/use-draft";

import type { Marking } from "./marking";

/**
 * Comments on a file or an app read outside a chat: they join the unsent message to `bot`. `waiting`
 * counts them and leads to that message, `surface` holds the field of the open one.
 */
export function useCommentsTo(
  bot: Bot,
  /** What the page shows, whose own comments open in place. */
  shown: MarkedFile,
  /** Puts the focus back where commenting starts. */
  focus: () => void,
): { marking: Marking; waiting: ReactNode; surface: ReactNode } {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wide = useWide();
  const { quotes, setQuotes } = useDraft(bot.id);
  const here = markedFileKey(shown);
  const onFile = useCallback(
    ({ file }: FileMark) => {
      if (markedFileKey(file) === here) return;
      switch (file.kind) {
        case "folder":
          void navigate({ to: "/files/view", search: { path: file.path } });
          return;
        case "app":
          void (file.page
            ? navigate({ to: "/apps/$app/$", params: { app: file.app, _splat: file.page } })
            : navigate({ to: "/apps/$app", params: { app: file.app } }));
          return;
        // What a chat named or drew is read only there.
        default:
          void navigate({ to: "/bots/$botId", params: { botId: bot.id } });
      }
    },
    [here, navigate, bot.id],
  );
  const { marking, strip, surface } = useQuotes({
    quotes,
    onQuotes: setQuotes,
    wide,
    focus,
    onFile,
  });
  const count = quotes.filter(({ mark }) => mark).length;
  const waiting = count ? (
    <section
      aria-label={t("files.marks.sent")}
      data-comments-waiting={count}
      // Clear of the phone's bar at the bottom.
      className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-3 mt-3 flex flex-none animate-rise flex-col gap-2.5 rounded-2xl bg-elevated p-3 shadow-float min-[900px]:bottom-3"
    >
      <div className="max-h-28 overflow-y-auto">{strip}</div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="min-w-0 text-footnote text-ink-2">
          {t("files.marks.waiting", { count, name: bot.name })}
        </p>
        <Link
          to="/bots/$botId"
          params={{ botId: bot.id }}
          data-action="to-message"
          className={buttonVariants({ variant: "primary" })}
        >
          {t("files.marks.write")}
        </Link>
      </div>
    </section>
  ) : null;
  return { marking, waiting, surface };
}
