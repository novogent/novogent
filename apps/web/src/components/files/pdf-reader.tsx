import { wordsAround, type MarkPlace } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CommentButton, type FileMarks } from "@/components/marks/marking";
import { commentHere, WordMarks, type PickedWords } from "@/components/marks/words";

import { SlideStrip } from "./slide-strip";

import "./pdf-words.css";

GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * A PDF shown one page at a time, drawn to the width of the page it sits on, with its words over
 * the drawing so they can be selected. A comment goes on the page, or on the words selected on it.
 * `strip` puts a small picture of every page under it, as slides are looked through.
 */
export default function PdfReader({
  bytes,
  marks,
  onError,
  strip = false,
}: {
  bytes: ArrayBuffer;
  marks: FileMarks | null;
  onError: () => void;
  strip?: boolean;
}) {
  const { t } = useTranslation();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const sheet = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const pages = pdf?.numPages ?? 0;
  const shown = marks?.shown ?? null;
  useEffect(() => {
    if (pages && shown?.mark.place.kind === "page") setPage(Math.min(shown.mark.place.page, pages));
  }, [shown, pages]);
  const wordsOf = useCallback(() => layer.current, []);
  const placeOf = useCallback(
    ({ whole, start, end }: PickedWords): MarkPlace => ({
      kind: "page",
      page,
      pages: Math.max(pages, 1),
      around: wordsAround(whole, start, end),
    }),
    [page, pages],
  );
  const all = marks?.marks;
  const here = useMemo(
    () =>
      (all ?? []).filter(({ place }) => (place.kind === "page" ? place.page === page : page === 1)),
    [all, page],
  );

  useEffect(() => {
    // pdf.js takes the buffer over, so it gets a copy and the query keeps its own.
    const task = getDocument({ data: new Uint8Array(bytes.slice(0)) });
    let live = true;
    task.promise.then(
      (doc) => {
        if (!live) return;
        setPdf(doc);
        setPage(1);
      },
      () => live && onError(),
    );
    return () => {
      live = false;
      // Destroying the loading task destroys the document it opened as well.
      void task.destroy();
    };
  }, [bytes, onError]);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = canvas.current;
    if (!pdf || !target || width === 0) return;
    let cancelled = false;
    let render: { cancel: () => void } | null = null;
    let words: TextLayer | null = null;
    // The last page's words go at once: they would lie over the new page's drawing.
    layer.current?.replaceChildren();
    void pdf.getPage(page).then((proxy) => {
      if (cancelled) return;
      const scale = width / proxy.getViewport({ scale: 1 }).width;
      const viewport = proxy.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      target.width = Math.floor(viewport.width * ratio);
      target.height = Math.floor(viewport.height * ratio);
      target.style.width = `${Math.floor(viewport.width)}px`;
      target.style.height = `${Math.floor(viewport.height)}px`;
      const task = proxy.render({
        canvas: target,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      });
      render = task;
      task.promise.catch(() => undefined);
      const container = layer.current;
      if (!container) return;
      container.style.setProperty("--total-scale-factor", String(scale));
      words = new TextLayer({
        textContentSource: proxy.streamTextContent(),
        container,
        viewport,
      });
      words.render().catch(() => undefined);
    });
    return () => {
      cancelled = true;
      render?.cancel();
      words?.cancel();
    };
  }, [pdf, page, width]);

  return (
    <div className="flex flex-col gap-3">
      {marks ? (
        <div className="flex justify-end">
          <CommentButton
            marks={marks}
            hint={t("files.marks.pageHint")}
            onPress={() =>
              commentHere(marks, sheet.current, layer.current, placeOf, {
                kind: "page",
                page,
                pages: Math.max(pages, 1),
                around: null,
              })
            }
          />
        </div>
      ) : null}
      <div ref={sheet} className="relative">
        {/* pdf.js paints the page's own paper; the frame shows only while the first page draws. */}
        <div ref={frame} className="relative card overflow-hidden">
          <canvas
            ref={canvas}
            data-pdf-page={page}
            aria-label={t("files.view.page", { page, pages })}
          />
          <div ref={layer} data-pdf-words className="pdf-words" />
        </div>
        {marks ? (
          <WordMarks root={sheet} contentOf={wordsOf} marks={marks} list={here} placeOf={placeOf} />
        ) : null}
      </div>
      {pages > 1 ? (
        <div className="flex items-center justify-center gap-2">
          <IconButton
            variant="filled"
            data-pdf-previous
            label={t("files.view.previous")}
            disabled={page <= 1}
            onClick={() => setPage((at) => Math.max(1, at - 1))}
          >
            <ChevronLeft aria-hidden strokeWidth={2} />
          </IconButton>
          <p
            aria-live="polite"
            className="min-w-28 text-center text-subhead tabular-nums text-ink-2"
          >
            {t("files.view.page", { page, pages })}
          </p>
          <IconButton
            variant="filled"
            data-pdf-next
            label={t("files.view.next")}
            disabled={page >= pages}
            onClick={() => setPage((at) => Math.min(pages, at + 1))}
          >
            <ChevronRight aria-hidden strokeWidth={2} />
          </IconButton>
        </div>
      ) : null}
      {strip && pdf && pages > 1 ? <SlideStrip pdf={pdf} page={page} onPick={setPage} /> : null}
    </div>
  );
}
