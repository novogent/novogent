import { SLIDES_MAX } from "@novogent/api/schemas/file-kinds";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

const WIDTH = 128;

/** One slide's small picture, drawn once it comes near the strip's window. */
function SmallSlide({
  pdf,
  page,
  current,
  onPick,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  current: boolean;
  onPick: (page: number) => void;
}) {
  const { t } = useTranslation();
  const button = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = button.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "0px 300px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = button.current;
    const strip = element?.closest("[data-slide-strip]");
    if (!current || !element || !strip) return;
    // Only the strip scrolls: `scrollIntoView` would move the page down to it as the file opens.
    const [slide, seen] = [element.getBoundingClientRect(), strip.getBoundingClientRect()];
    if (slide.left < seen.left) strip.scrollBy({ left: slide.left - seen.left - 8 });
    else if (slide.right > seen.right) strip.scrollBy({ left: slide.right - seen.right + 8 });
  }, [current]);

  useEffect(() => {
    const target = canvas.current;
    if (!near || !target) return;
    let cancelled = false;
    let render: { cancel: () => void } | null = null;
    void pdf
      .getPage(page)
      .then((proxy) => {
        if (cancelled) return;
        const ratio = window.devicePixelRatio || 1;
        const viewport = proxy.getViewport({
          scale: (WIDTH / proxy.getViewport({ scale: 1 }).width) * ratio,
        });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        const task = proxy.render({ canvas: target, viewport });
        render = task;
        return task.promise;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      render?.cancel();
    };
  }, [near, pdf, page]);

  return (
    <button
      ref={button}
      type="button"
      data-slide={page}
      aria-label={t("files.slides.slide", { page })}
      aria-current={current ? "true" : undefined}
      onClick={() => onPick(page)}
      className={cn(
        "pressable flex-none overflow-hidden rounded-lg bg-fill-1",
        current ? "ring-2 ring-accent" : "ring-1 ring-line",
      )}
    >
      <canvas ref={canvas} aria-hidden className="block h-auto min-h-18 w-32" />
    </button>
  );
}

/** Every slide as a small picture in one row that scrolls sideways; pressing one shows it. */
export function SlideStrip({
  pdf,
  page,
  onPick,
}: {
  pdf: PDFDocumentProxy;
  page: number;
  onPick: (page: number) => void;
}) {
  const { t } = useTranslation();
  const strip = (
    <ul
      data-slide-strip
      aria-label={t("files.slides.all")}
      className="flex items-start gap-2 overflow-x-auto p-1"
    >
      {Array.from({ length: pdf.numPages }, (_, index) => (
        <li key={index} className="flex-none">
          <SmallSlide pdf={pdf} page={index + 1} current={index + 1 === page} onPick={onPick} />
        </li>
      ))}
    </ul>
  );
  if (pdf.numPages < SLIDES_MAX) return strip;
  return (
    <>
      {strip}
      <p className="px-1 text-footnote text-ink-2">{t("files.slides.most", { max: SLIDES_MAX })}</p>
    </>
  );
}
