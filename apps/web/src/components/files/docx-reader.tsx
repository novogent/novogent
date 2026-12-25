import {
  nthAround,
  placeQuote,
  readWordMessage,
  wordClear,
  wordMarks,
  wordPage,
  wordsAround,
  type MarkPlace,
  type WordMark,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import mammoth from "mammoth";
import { Copy, MessageSquarePlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { OfferBar, type Offered } from "@/components/chat/quotes";
import { useCopy } from "@/components/chat/use-copy";
import {
  CommentButton,
  CornerPins,
  MarkPin,
  type FileMarks,
  type ShownMark,
} from "@/components/marks/marking";
import { aroundOf, visibleBox } from "@/components/marks/words";
import { ListSkeleton } from "@/components/states";
import { useFrameTheme } from "@/lib/page-frame";
import { randomId } from "@/lib/random-id";

/** Words picked in the frame, moved to where they stand on the screen. */
interface PickedInFrame extends Offered {
  text: string;
  start: number;
  end: number;
}

/**
 * A Word document (.docx) as its text, headings, lists, tables and pictures, in the app's theme.
 * With `marks` its words can be commented on: the frame says which are selected and where the
 * marked ones end, and the offer and the pins are drawn here, over it.
 */
export default function DocxReader({
  bytes,
  name,
  marks,
  onError,
}: {
  bytes: ArrayBuffer;
  name: string;
  marks: FileMarks | null;
  onError: () => void;
}) {
  const { t } = useTranslation();
  const { copy } = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const theme = useFrameTheme(box);
  const [html, setHtml] = useState<string | null>(null);
  const [token] = useState(randomId);
  // A new object each time the frame is drawn, as it then has none of the marks.
  const [drawn, setDrawn] = useState<{ text: string } | null>(null);
  const [picked, setPicked] = useState<PickedInFrame | null>(null);
  const [pins, setPins] = useState<readonly { id: string; x: number; y: number }[]>([]);
  const handled = useRef<ShownMark | null>(null);
  const marking = marks !== null;

  useEffect(() => {
    let live = true;
    mammoth.convertToHtml({ arrayBuffer: bytes.slice(0) }).then(
      (result) => live && setHtml(result.value),
      () => live && onError(),
    );
    return () => {
      live = false;
    };
  }, [bytes, onError]);

  useEffect(() => {
    if (!marking) return;
    const onMessage = (event: MessageEvent) => {
      const from = frame.current;
      if (!from || event.source !== from.contentWindow) return;
      const message = readWordMessage(event.data, token);
      if (message?.type === "novogent:words") setDrawn({ text: message.text });
      else if (message?.type === "novogent:pins") setPins(message.pins);
      else if (message?.type === "novogent:picked") {
        const { picked: words } = message;
        const outer = from.getBoundingClientRect();
        setPicked(
          words && words.text.trim() && words.end > words.start
            ? {
                text: words.text.trim(),
                start: words.start,
                end: words.end,
                words: new DOMRect(outer.left + words.x, outer.top + words.y, words.w, words.h),
                frame: visibleBox(from),
              }
            : null,
        );
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [marking, token]);

  const list = marks?.marks;
  const found = useMemo(() => {
    if (!drawn || !list) return [];
    return list.flatMap(({ id, words, place }): WordMark[] => {
      const around = aroundOf(place);
      const nth = around && nthAround(drawn.text, words, around);
      const at = nth === null ? null : placeQuote([drawn.text], words, nth);
      return at ? [{ id, start: at.start.at, end: at.end.at }] : [];
    });
  }, [drawn, list]);
  const shown = marks?.shown ?? null;
  useEffect(() => {
    if (!drawn) return;
    const show = shown && handled.current !== shown ? shown.id : null;
    handled.current = shown;
    frame.current?.contentWindow?.postMessage(wordMarks(token, found, show), "*");
  }, [drawn, found, shown, token]);

  const taken = () => {
    frame.current?.contentWindow?.postMessage(wordClear(token), "*");
    setPicked(null);
  };
  const comment = (words: PickedInFrame | null) => {
    if (!marks || !drawn) return;
    const place: MarkPlace = words
      ? {
          kind: "words",
          around: wordsAround(drawn.text, words.start, words.end),
          lines: null,
        }
      : { kind: "file" };
    if (marks.add(words?.text ?? "", place)) taken();
  };
  const height = frame.current?.clientHeight ?? 0;
  const page = useMemo(
    () => (html !== null && theme ? wordPage(html, theme, marking ? token : undefined) : null),
    [html, theme, marking, token],
  );

  // The sandbox allows scripts even where the page's policy runs none: a frame without them cannot
  // be checked by an accessibility scan, which waits on it.
  return (
    <div ref={box} className="flex flex-col gap-2">
      {marks ? (
        <div className="flex justify-end">
          <CommentButton
            marks={marks}
            hint={t("files.marks.wordsHint")}
            onPress={() => comment(picked)}
          />
        </div>
      ) : null}
      {page !== null ? (
        <div className="relative">
          <iframe
            ref={frame}
            data-docx
            title={name}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            srcDoc={page}
            className="h-[min(75dvh,900px)] w-full rounded-xl border-0 bg-fill-1 ring-[0.5px] ring-line"
          />
          {marks ? (
            <>
              {pins.map(({ id, x, y }) => {
                const mark = marks.marks.find((each) => each.id === id);
                // A pin whose words scrolled out of the frame goes with them.
                return mark && y > -12 && y < height ? (
                  <MarkPin
                    key={id}
                    mark={mark}
                    marks={marks}
                    style={{ left: Math.max(0, x - 6), top: Math.max(0, y - 22) }}
                  />
                ) : null;
              })}
              <CornerPins
                marks={marks}
                list={
                  drawn ? marks.marks.filter(({ id }) => !found.some((each) => each.id === id)) : []
                }
              />
            </>
          ) : null}
        </div>
      ) : (
        <ListSkeleton label={t("common.loading")} rows={6} />
      )}
      {marks && picked ? (
        <OfferBar
          picked={picked}
          within={box.current?.closest("dialog") ?? null}
          onTaken={taken}
          actions={[
            {
              action: "comment-selection",
              label: t("files.marks.comment"),
              icon: <MessageSquarePlus aria-hidden />,
              onPick: comment,
            },
            {
              action: "copy-selection",
              label: t("files.marks.copy"),
              icon: <Copy aria-hidden />,
              onPick: ({ text }) => void copy(text),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
