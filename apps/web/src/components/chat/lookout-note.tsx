import type {
  LookoutAnswer,
  LookoutDepth,
  LookoutNote,
  LookoutTag,
} from "@novogent/api/schemas/lookout";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Lightbulb, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Markdown } from "./markdown";

/** What the chat tray needs to show the lookout's note and act on it. */
export interface TrayNote {
  /** The note showing beside the chat, or null. */
  note: LookoutNote | null;
  /** The message box holds the note's quote, so the tray leaves it out. */
  carrying: boolean;
  botName: string;
  /** Shows the explanation the note came with. */
  open: () => void;
  /** Rewrites the explanation more plainly or in more detail; false when none came. */
  explain: (depth: LookoutDepth) => Promise<boolean>;
  answer: (answer: LookoutAnswer) => void;
  /**
   * Quotes the note in the empty message box, ready for the person's words to the Bot; false when
   * the box holds text.
   */
  ask: () => boolean;
  turnOff: () => void;
}

/** A note about the work itself warns; one about how something works informs. */
export function LookoutIcon({ tag, className }: { tag: LookoutTag; className?: string }) {
  const Icon = tag === "heads_up" ? TriangleAlert : Lightbulb;
  return (
    <Icon
      aria-hidden
      strokeWidth={1.85}
      className={`size-4 flex-none ${tag === "heads_up" ? "text-warning" : "text-accent"} ${className ?? ""}`}
    />
  );
}

/**
 * The note opened in the chat tray: its line and, once the person opens it, the title and
 * explanation it came with, with the person's answers. Each answer closes the note; asking for it
 * more plainly or in more detail rewrites the explanation in place.
 */
export function LookoutPanel({
  id,
  note,
  botName,
  open,
  explain,
  answer,
  ask,
  turnOff,
}: { id: string; note: LookoutNote } & Pick<
  TrayNote,
  "botName" | "open" | "explain" | "answer" | "ask" | "turnOff"
>) {
  const { t } = useTranslation();
  const [writing, setWriting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [boxFull, setBoxFull] = useState(false);
  const write = (depth: LookoutDepth) => {
    setWriting(true);
    setFailed(false);
    setBoxFull(false);
    void explain(depth).then((done) => {
      setWriting(false);
      setFailed(!done);
    });
  };
  const explained = note.opened;
  return (
    <section
      id={id}
      aria-label={t("chat.lookout.label")}
      data-lookout-panel
      data-explained={explained || undefined}
      className="flex flex-col gap-2 px-2.5 pt-2 pb-1"
    >
      <p className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        <LookoutIcon tag={note.tag} />
        {t(`chat.lookout.${note.tag}`)}
      </p>
      {explained ? (
        <>
          <h3 className="text-subhead font-semibold text-ink">{note.title}</h3>
          <div className="max-h-[min(40vh,20rem)] overflow-y-auto">
            <Markdown text={note.explanation} />
          </div>
        </>
      ) : (
        <p className="text-subhead text-ink">{note.learn}</p>
      )}
      {writing ? (
        <p role="status" className="text-footnote text-shimmer">
          {t("chat.lookout.writing")}
        </p>
      ) : failed || boxFull ? (
        <p role="alert" className="text-footnote text-danger">
          {t(failed ? "chat.lookout.failed" : "chat.lookout.boxHasText")}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {explained ? (
          <>
            <Button size="sm" data-lookout="understood" onClick={() => answer("understood")}>
              {t("chat.lookout.understood")}
            </Button>
            <Button
              size="sm"
              variant="accent"
              data-lookout="ask"
              onClick={() => setBoxFull(!ask())}
            >
              {t("chat.lookout.ask", { name: botName })}
            </Button>
            <Button
              size="sm"
              variant="quiet"
              data-lookout="simpler"
              disabled={writing}
              onClick={() => write("simpler")}
            >
              {t("chat.lookout.simpler")}
            </Button>
            <Button
              size="sm"
              variant="quiet"
              data-lookout="detail"
              disabled={writing}
              onClick={() => write("detail")}
            >
              {t("chat.lookout.detail")}
            </Button>
            <Button
              size="sm"
              variant="quiet"
              data-lookout="not-relevant"
              onClick={() => answer("not_relevant")}
            >
              {t("chat.lookout.notRelevant")}
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" data-lookout="more" onClick={open}>
              {t("chat.lookout.more")}
            </Button>
            <Button size="sm" variant="quiet" data-lookout="known" onClick={() => answer("known")}>
              {t("chat.lookout.known")}
            </Button>
            <Button
              size="sm"
              variant="quiet"
              data-lookout="dismiss"
              onClick={() => answer("dismissed")}
            >
              {t("chat.lookout.dismiss")}
            </Button>
          </>
        )}
        <Button size="sm" variant="quiet" data-lookout="off" className="ms-auto" onClick={turnOff}>
          {t("chat.lookout.off")}
        </Button>
      </div>
    </section>
  );
}
