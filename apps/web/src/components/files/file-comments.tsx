import type { Bot } from "@novogent/api/schemas/bots";
import {
  botAbove,
  homeRosterRow,
  markedFileKey,
  MAX_QUOTES,
  type DraftQuote,
  type FileMark,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useBotOptions } from "@/components/bot-options";
import { useQuotes } from "@/components/chat/quotes";
import { MarkingContext } from "@/components/marks/marking";
import { browserStorage, useWide } from "@/components/shell/browser";
import { useShell } from "@/components/shell/shell-context";
import { moveQuotes, useDraft } from "@/lib/use-draft";

const CHOSEN_KEY = "novogent.files.commentBot";

/**
 * Comments on a working-folder file read outside a chat. They join the unsent message to one Bot:
 * the one whose folder holds the file, else the one last chosen, else the person's usual one. The
 * reader is shown alone to a person who may write to no Bot.
 */
export function FileComments({ path, children }: { path: string; children: ReactNode }) {
  const { roster } = useShell();
  const rows = useMemo(() => roster.rows.filter((row) => row.can.message), [roster.rows]);
  const bots = useMemo(() => rows.flatMap((row) => (row.bot ? [row.bot] : [])), [rows]);
  const [chosen, setChosen] = useState<string | null>(null);
  const known = (id: string | null | undefined) => bots.find((bot) => bot.id === id);
  const bot =
    known(chosen) ??
    known(botAbove(path)) ??
    known(browserStorage.getItem(CHOSEN_KEY)) ??
    known(homeRosterRow(rows, null)?.id) ??
    bots[0];
  if (!bot) return children;
  return (
    <CommentsTo bot={bot} bots={bots} path={path} onBot={setChosen}>
      {children}
    </CommentsTo>
  );
}

function CommentsTo({
  bot,
  bots,
  path,
  onBot,
  children,
}: {
  bot: Bot;
  bots: readonly Bot[];
  path: string;
  onBot: (id: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wide = useWide();
  const { quotes, setQuotes } = useDraft(bot.id);
  const options = useBotOptions(bots);
  const root = useRef<HTMLDivElement>(null);
  const focus = useCallback(
    () => root.current?.querySelector<HTMLElement>("[data-action='comment']")?.focus(),
    [],
  );
  const here = markedFileKey({ kind: "folder", path });
  const onFile = useCallback(
    ({ file }: FileMark) => {
      if (markedFileKey(file) === here) return;
      // A file a chat named is read only there.
      if (file.kind === "chat") void navigate({ to: "/bots/$botId", params: { botId: bot.id } });
      else void navigate({ to: "/files/view", search: { path: file.path } });
    },
    [here, navigate, bot.id],
  );
  const quoting = useQuotes({ quotes, onQuotes: setQuotes, wide, focus, onFile });
  const waiting = quotes.filter(({ mark }) => mark).length;

  const choose = useCallback(
    async (next: string) => {
      const ofFile = ({ mark }: DraftQuote) =>
        mark !== undefined && markedFileKey(mark.file) === here;
      if (!(await moveQuotes(bot.id, next, ofFile))) {
        toast.error(t("files.marks.tooMany", { count: MAX_QUOTES }));
        return;
      }
      browserStorage.setItem(CHOSEN_KEY, next);
      onBot(next);
    },
    [bot.id, here, onBot, t],
  );
  const marking = useMemo(
    () => ({
      ...quoting.marking,
      target:
        options.length > 1 ? (
          <Select
            bare
            data-action="comment-bot"
            aria-label={t("files.marks.to")}
            options={options}
            value={bot.id}
            onValueChange={(next) => void choose(next)}
            display={(option) => (
              <>
                {option?.lead}
                <span className="max-w-24 truncate">{option?.label}</span>
                <ChevronDown aria-hidden className="size-4 flex-none text-ink-3" />
              </>
            )}
            className="pressable h-control-md gap-1.5 rounded-full bg-fill-1 ps-1.5 pe-2.5 text-subhead font-medium hover:bg-fill-2"
          />
        ) : null,
    }),
    [quoting.marking, options, bot.id, choose, t],
  );

  return (
    <MarkingContext.Provider value={marking}>
      <div ref={root}>
        {children}
        {waiting ? (
          <section
            aria-label={t("files.marks.sent")}
            data-comments-waiting={waiting}
            // Clear of the phone's bar at the bottom.
            className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-3 mt-3 flex animate-rise flex-col gap-2.5 rounded-2xl bg-elevated p-3 shadow-float min-[900px]:bottom-3"
          >
            <div className="max-h-28 overflow-y-auto">{quoting.strip}</div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="min-w-0 text-footnote text-ink-2">
                {t("files.marks.waiting", { count: waiting, name: bot.name })}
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
        ) : null}
      </div>
      {quoting.surface}
    </MarkingContext.Provider>
  );
}
