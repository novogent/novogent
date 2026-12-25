import type { DrawnPage, PageFindings } from "@novogent/api/schemas/pages";
import { pageWidth, usePointing, type FrameSend } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Maximize2 } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { Lightbox } from "@/components/lightbox";
import { CornerPins, useFileMarks, type MarkableFile } from "@/components/marks/marking";
import { PointBar, PointButton, useShownPart } from "@/components/marks/pointing";
import { PageFrame } from "@/components/page-frame";
import { useFrameTheme } from "@/lib/page-frame";
import { client } from "@/utils/orpc";

const MIN_HEIGHT = 64;
const MAX_HEIGHT = 1200;
const MAX_WIDTH = 960;

/**
 * A Bot's page drawn live in a reply: a card that follows the chat's theme and its content's
 * height, no wider than the page asks, with `window.novogent.data`, under a caption with the way to
 * full screen. Without `onSend` (outside a Bot's chat) its prompts answer undelivered.
 */
export function LiveFramePage({
  marker,
  page,
  css,
  title,
  caption,
  data = null,
  start,
  onSend,
  drawn = null,
  mark = null,
}: {
  /** What the page shows, named on the figure: a preview's file or a view's name. */
  marker: { "data-preview": string } | { "data-view": string };
  page: string;
  /** The page's Tailwind classes and icons, as the server compiled them. */
  css: string;
  /** The frame's accessible name. */
  title: string;
  caption: ReactNode;
  data?: unknown;
  start: number;
  onSend: FrameSend | null;
  /** The Bot whose reply this is and the page it drew, so the Bot hears of the page's faults. */
  drawn?: { botId: string; page: DrawnPage } | null;
  /** The page as a comment on a part of it names it; none for a page nobody points at. */
  mark?: MarkableFile | null;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLElement>(null);
  const theme = useFrameTheme(box);
  const [height, setHeight] = useState(start);
  const [full, setFull] = useState(false);
  const pointing = usePointing();
  const marks = useFileMarks(mark);
  useShownPart(pointing, marks);
  const onHeight = useCallback(
    (measured: number) => setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, measured))),
    [],
  );
  const onFindings = (findings: PageFindings) => {
    // The person loses nothing when a note to the Bot is lost.
    if (drawn && findings.problems.length > 0)
      client.pages.drawn({ ...drawn, findings }).catch(() => {});
  };
  // A view's page draws other people's replies, so what it reads there has no way out.
  const offline = "data-view" in marker;
  const shared = { page, css, title, data, onSend, offline, surface: "card" } as const;
  const width = useMemo(() => pageWidth(page), [page]);

  return (
    <figure
      ref={box}
      {...marker}
      data-preview-page={mark?.file.kind === "preview" ? mark.file.path : undefined}
      // A width of its own, since a reply's bubble shrinks to what it holds and a frame holds 300px.
      style={{ width: width ?? MAX_WIDTH }}
      className="m-0 flex max-w-full flex-col gap-1"
    >
      {theme ? (
        <div className="relative">
          <PageFrame
            {...shared}
            theme={theme}
            onHeight={onHeight}
            onFindings={drawn ? onFindings : undefined}
            pointing={marks ? pointing : null}
            style={{ height }}
            className="block w-full rounded-3xl border-0 bg-transparent"
          />
          {marks ? <CornerPins marks={marks} list={marks.marks} /> : null}
        </div>
      ) : (
        <div style={{ height: start }} />
      )}
      <PointBar pointing={pointing} marks={marks} />
      <figcaption className="flex items-center justify-between gap-2 text-caption text-ink-2">
        <span className="min-w-0 truncate">{caption}</span>
        <span className="flex-1" />
        {marks ? <PointButton pointing={pointing} look="row" /> : null}
        <Button
          variant="quiet"
          size="sm"
          data-preview-full
          onClick={() => setFull(true)}
          icon={<Maximize2 aria-hidden />}
          className="gap-1 px-2 [&_svg]:size-3.5"
        >
          {t("common.fullScreen")}
        </Button>
      </figcaption>
      {theme ? (
        <Lightbox
          open={full}
          onClose={() => setFull(false)}
          title={title}
          className="place-items-stretch px-0 pb-0"
        >
          <PageFrame
            {...shared}
            theme={theme}
            style={width ? { maxWidth: width } : undefined}
            className="size-full justify-self-center border-0 bg-transparent"
          />
        </Lightbox>
      ) : null}
    </figure>
  );
}

/** The card a live page will stand in while it is read. */
export function LiveFramePlaceholder({ label, height }: { label: string; height: number }) {
  return (
    <div
      role="status"
      aria-label={label}
      style={{ width: MAX_WIDTH, height }}
      className="max-w-full animate-pulse rounded-3xl bg-fill-1"
    />
  );
}
