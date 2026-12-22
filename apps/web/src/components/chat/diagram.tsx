import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Check, Code, Copy, Workflow } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

import { useTheme } from "@/components/theme-provider";
import type { DiagramColours, DrawnDiagram } from "@/lib/diagram";

import { useCopy } from "./use-copy";

type DiagramModule = typeof import("@/lib/diagram");

// Mermaid is the heaviest renderer in a reply, so it loads only when a reply has a diagram.
let loading: Promise<DiagramModule> | null = null;
/** A streaming reply's diagram is drawn once its source has been still this long. */
const SETTLE_MS = 300;

/** The page's token colours as the diagram sees them, from where it sits (the Bot's hue included). */
function coloursAt(element: HTMLElement, module: DiagramModule, dark: boolean): DiagramColours {
  const probe = document.createElement("span");
  element.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const surface = module.hexColour(read("--ng-sunken"));
  const colours = {
    ink: module.hexColour(read("--ng-ink"), surface),
    muted: module.hexColour(read("--ng-ink-2"), surface),
    accent: module.hexColour(read("--ng-accent"), surface),
    soft: module.hexColour(read("--ng-accent-soft"), surface),
    line: module.hexColour(read("--ng-line-strong"), surface),
    series: Array.from({ length: 8 }, (_, index) =>
      module.hexColour(read(`--ng-data-${index + 1}`), surface),
    ),
    surface,
    dark,
  };
  probe.remove();
  return colours;
}

/**
 * A Mermaid diagram from a reply, drawn as a picture in the page's colours, with its source a tap
 * away. While the source is still arriving or cannot be drawn, the source shows as code.
 */
export const DiagramView = memo(function DiagramView({ source }: { source: string }) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { copied, copy } = useCopy();
  const box = useRef<HTMLElement>(null);
  const [drawn, setDrawn] = useState<{ source: string; picture: DrawnDiagram } | null>(null);
  const [failed, setFailed] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      loading ??= import("@/lib/diagram");
      void loading
        .then(async (module) => {
          const element = box.current;
          if (!element || !live) return;
          const picture = await module.drawDiagram(
            source,
            coloursAt(element, module, resolvedTheme === "dark"),
          );
          if (live) {
            setDrawn({ source, picture });
            setFailed(false);
          }
        })
        .catch(() => live && setFailed(true));
    }, SETTLE_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [source, resolvedTheme]);

  const picture = drawn?.source === source && !failed ? drawn.picture : null;
  const asCode = showSource || !picture;
  return (
    <figure
      ref={box}
      data-diagram={picture ? "drawn" : "source"}
      className="m-0 overflow-hidden rounded-xl bg-sunken ring-[0.5px] ring-line-strong"
    >
      <figcaption className="flex h-9 items-center justify-between gap-2 pe-1 ps-4">
        <span className="flex items-center gap-1.5 text-caption text-ink-2">
          <Workflow aria-hidden className="size-3.5" />
          {t("chat.diagram.label")}
        </span>
        <span className="flex items-center">
          {picture ? (
            <Button
              variant="quiet"
              size="sm"
              aria-pressed={showSource}
              onClick={() => setShowSource((shown) => !shown)}
              icon={<Code aria-hidden />}
            >
              {t("chat.diagram.source")}
            </Button>
          ) : null}
          <Button
            variant="quiet"
            size="sm"
            onClick={() => void copy(source)}
            aria-label={copied ? t("chat.code.copied") : t("chat.diagram.copy")}
            title={t("chat.diagram.copy")}
            icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          >
            {copied ? t("chat.code.copied") : t("chat.actions.copy")}
          </Button>
        </span>
      </figcaption>
      {asCode ? (
        <pre
          tabIndex={0}
          className="overflow-x-auto px-4 pt-0.5 pb-3.5 font-mono text-footnote leading-[1.65] whitespace-pre-wrap"
        >
          <code>{source}</code>
        </pre>
      ) : (
        <div tabIndex={0} className="overflow-x-auto px-4 pb-4">
          <img
            src={picture.src}
            width={picture.width}
            height={picture.height}
            alt={picture.title ?? t("chat.diagram.alt")}
            className="mx-auto h-auto max-w-full"
          />
        </div>
      )}
    </figure>
  );
});
