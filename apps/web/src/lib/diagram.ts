import { inkOn } from "@novogent/tokens";
import mermaid from "mermaid";

/** The colours a diagram is drawn in, already resolved from the page's tokens. */
export interface DiagramColours {
  ink: string;
  muted: string;
  accent: string;
  soft: string;
  line: string;
  /** The data palette (`--ng-data-*`), one hue per series or slice. */
  series: string[];
  surface: string;
  dark: boolean;
}

export interface DrawnDiagram {
  /** An SVG document, shown as a picture so nothing in it runs or loads. */
  src: string;
  width: number;
  height: number;
  /** The diagram's own accessible title (`accTitle`), when it has one. */
  title: string | null;
}

let count = 0;

/**
 * A colour any CSS can name, as the `#rrggbb` Mermaid's colour maths reads; a see-through colour
 * is laid over `under` first.
 */
export function hexColour(colour: string, under?: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return colour;
  if (under) {
    context.fillStyle = under;
    context.fillRect(0, 0, 1, 1);
  }
  context.fillStyle = colour;
  context.fillRect(0, 0, 1, 1);
  const [r = 128, g = 128, b = 128] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The picture's box as `x y width height`, grown to everything it drew: Mermaid leaves some of
 * its own drawing outside the box it gives, such as a pie's title longer than half the pie and
 * its legend, which a picture then cuts off. It is measured in the page, where the text has a size.
 */
function drawnBox(root: Element): [number, number, number, number] {
  const given = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const [x = 0, y = 0, width = 0, height = 0] = given.every(Number.isFinite) ? given : [];
  const holder = document.createElement("div");
  holder.style.cssText = "position:absolute;left:-100000px;top:0;visibility:hidden";
  const live = document.importNode(root, true) as SVGSVGElement;
  holder.append(live);
  document.body.append(holder);
  try {
    const drawn = live.getBBox();
    if (!drawn.width || !drawn.height) return [x, y, width, height];
    const left = Math.floor(Math.min(x, drawn.x));
    const top = Math.floor(Math.min(y, drawn.y));
    const right = Math.ceil(Math.max(x + width, drawn.x + drawn.width));
    const bottom = Math.ceil(Math.max(y + height, drawn.y + drawn.height));
    return [left, top, right - left, bottom - top];
  } finally {
    holder.remove();
  }
}

/**
 * Draws a Mermaid diagram as an SVG picture. Mermaid runs at its strict level (labels sanitized,
 * no click handlers), labels are SVG text in a system font a picture can use, and a source a Bot
 * wrote cannot raise that level from inside the diagram.
 */
export async function drawDiagram(source: string, colours: DiagramColours): Promise<DrawnDiagram> {
  // A chart's slices and series take the data palette, a hue each; Mermaid's own pie would paint
  // its second and third slices in the surface itself. Past the palette, the hues come round again.
  const pies = Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [
      `pie${index + 1}`,
      colours.series[index % colours.series.length] ?? colours.accent,
    ]),
  );
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    htmlLabels: false,
    theme: "base",
    fontFamily: "system-ui, sans-serif",
    themeVariables: {
      darkMode: colours.dark,
      background: colours.surface,
      mainBkg: colours.soft,
      primaryColor: colours.soft,
      primaryTextColor: colours.ink,
      primaryBorderColor: colours.accent,
      secondaryColor: colours.surface,
      tertiaryColor: colours.surface,
      lineColor: colours.muted,
      textColor: colours.ink,
      noteBkgColor: colours.surface,
      noteTextColor: colours.ink,
      noteBorderColor: colours.line,
      fontFamily: "system-ui, sans-serif",
      ...pies,
      pieOpacity: "1",
      pieStrokeColor: colours.surface,
      pieOuterStrokeColor: colours.line,
      pieTitleTextColor: colours.ink,
      pieSectionTextColor: colours.ink,
      pieLegendTextColor: colours.ink,
      xyChart: {
        plotColorPalette: colours.series.join(","),
      },
    },
  });
  count += 1;
  const { svg } = await mermaid.render(`novogent-diagram-${count}`, source);
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = parsed.documentElement;
  if (root.nodeName !== "svg") throw new Error("Mermaid drew no picture");
  const box = drawnBox(root);
  root.setAttribute("viewBox", box.join(" "));
  const width = Math.max(1, Math.ceil(box[2]));
  const height = Math.max(1, Math.ceil(box[3]));
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  root.removeAttribute("style");
  // Mermaid gives every pie label one colour, which cannot read on both the darkest and the
  // lightest slice; each label takes the ink or the surface, whichever reads on its own slice.
  const [darkText, lightText] = colours.dark
    ? [colours.surface, colours.ink]
    : [colours.ink, colours.surface];
  const slices = root.querySelectorAll("path.pieCircle");
  root.querySelectorAll("text.slice").forEach((label, index) => {
    const fill = slices[index]?.getAttribute("fill");
    if (!fill) return;
    const text = inkOn(fill) === "dark" ? darkText : lightText;
    label.setAttribute("style", `${label.getAttribute("style") ?? ""};fill:${text}`);
  });
  const title = root.querySelector("title")?.textContent?.trim() || null;
  const text = new XMLSerializer().serializeToString(root);
  return {
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`,
    width,
    height,
    title,
  };
}
