import type { NotesOfReply } from "@novogent/core";
import { ReplyNotesContext, useUndoWrote, useWroteWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Brain, BrainCog } from "lucide-react";
import { lazy, Suspense, useContext, useState } from "react";

const MemorySheet = lazy(() =>
  import("./memory-sheet").then((module) => ({ default: module.MemorySheet })),
);

const line = "flex min-h-11 max-w-full items-center gap-2 text-start text-footnote text-ink-2";
const pressed = cn("pressable min-w-0 rounded-xl", line);

/**
 * Under a reply: how many remembered facts the Bot was given for it, and what it remembered while
 * it answered, with an undo. Each line opens the facts, to read, correct or forget them.
 */
export function MemoryLines({ replyId, botName }: { replyId: string; botName: string }) {
  const notes = useContext(ReplyNotesContext)?.byReply.get(replyId);
  return notes ? <Lines replyId={replyId} notes={notes} botName={botName} /> : null;
}

function Lines({
  replyId,
  notes: { used, wrote },
  botName,
}: {
  replyId: string;
  notes: NotesOfReply;
  botName: string;
}) {
  const { t } = useTranslation();
  const wroteWords = useWroteWords();
  // The sheet's code stays once it opened, so closing it can animate.
  const [open, setOpen] = useState<"used" | "wrote" | null>(null);
  const [shown, setShown] = useState<"used" | "wrote" | null>(null);
  const [late, setLate] = useState(false);
  const show = (which: "used" | "wrote", tooLate = false) => {
    setShown(which);
    setLate(tooLate);
    setOpen(which);
  };
  const { busy, undo } = useUndoWrote(() => show("wrote", true));
  const [only] = wrote.length === 1 ? wrote : [];
  return (
    <div className="flex flex-col items-start" data-memory-lines>
      {used ? (
        <button
          type="button"
          data-memory="used"
          aria-haspopup="dialog"
          onClick={() => show("used")}
          className={pressed}
        >
          <Brain aria-hidden className="size-3.5 shrink-0" />
          <span className="text-pretty">{t("chat.memory.used", { count: used.count })}</span>
        </button>
      ) : null}
      {wrote.length > 0 ? (
        <div className="flex max-w-full items-center gap-2">
          <button
            type="button"
            data-memory="wrote"
            aria-haspopup="dialog"
            onClick={() => show("wrote")}
            className={pressed}
          >
            <BrainCog aria-hidden className="size-3.5 shrink-0" />
            <span className="line-clamp-2 min-w-0 text-pretty [overflow-wrap:anywhere]">
              {only ? wroteWords(only) : t("chat.memory.wrote", { count: wrote.length })}
            </span>
          </button>
          {only && only.state === "latest" ? (
            <Button
              size="sm"
              busy={busy !== null}
              onClick={() => undo(only.change)}
              data-action="undo-remembered"
            >
              {t("memory.undo")}
              <span className="sr-only"> {wroteWords(only)}</span>
            </Button>
          ) : null}
        </div>
      ) : null}
      {shown ? (
        <Suspense fallback={null}>
          <MemorySheet
            open={open !== null}
            onOpenChange={(next) => !next && setOpen(null)}
            replyId={replyId}
            botName={botName}
            kind={shown}
            wrote={shown === "wrote" ? wrote : []}
            notes={shown === "wrote" ? wrote.map(({ id }) => id) : used ? [used.id] : []}
            late={late}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
