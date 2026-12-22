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

/**
 * The markup Mermaid's sanitizer leaves in a diagram's texts: KaTeX's MathML and plain formatting,
 * with no element or attribute that can name an address (no pictures, no `style`, no `src`).
 */
const TEXT_MARKUP = {
  USE_PROFILES: { mathMl: true },
  ADD_TAGS: ["b", "br", "code", "div", "em", "i", "p", "s", "small", "span", "strong", "u"],
  ADD_ATTR: ["class"],
  FORBID_TAGS: ["mglyph"],
};
/** Keeps words and maths on one line, as the `style` Mermaid gives such a line and loses above. */
const MATH_LINES =
  ":is(#katex-temp, foreignObject div) > div:has(math)" +
  "{display:flex;align-items:center;justify-content:center;white-space:nowrap}";
/** Settings only this file gives: Mermaid drops them from a source's own directives. */
const OWN_SETTINGS = [
  "secure",
  "securityLevel",
  "startOnLoad",
  "maxTextSize",
  "suppressErrorRendering",
  "maxEdges",
  "dompurifyConfig",
];

let count = 0;
let last: Promise<unknown> = Promise.resolve();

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

/** `MATH_LINES` for the document, or the picture, it is added to. */
function mathLines(page: Document): HTMLStyleElement {
  const style = page.createElement("style");
  style.textContent = MATH_LINES;
  return style;
}

/** An element of the page, as wide as the window and out of sight, for frames to be laid out in. */
function hiddenHolder(): HTMLElement {
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText =
    "position:fixed;left:-200vw;top:0;width:100vw;height:100vh;visibility:hidden";
  document.body.append(holder);
  return holder;
}

/** The frame's empty page, closed to the network and to scripts before anything is drawn in it. */
function closedPage(frame: HTMLIFrameElement): Document {
  const page = frame.contentDocument;
  if (!page) throw new Error("the frame has no page to draw in");
  const policy = page.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
  page.head.append(policy, mathLines(page));
  return page;
}

/**
 * Mermaid's own drawing of a source. A source can name addresses in its styles and labels, and a
 * live page would fetch them, so Mermaid draws in the frame of its `sandbox` level, which is
 * closed as soon as Mermaid adds it: the source is parsed after that. Two things reach this page
 * itself: a text with maths is measured here, which `TEXT_MARKUP` keeps from naming an address,
 * and an image node is fetched here, so a source with one is not drawn. One at a time: Mermaid
 * keeps the settings and some diagrams' state for the whole page.
 */
async function render(source: string): Promise<Element> {
  const { db } = await mermaid.mermaidAPI.getDiagramFromText(source);
  const { nodes = [] } = (db as { getData?: () => { nodes?: object[] } }).getData?.() ?? {};
  if (nodes.some((node) => "img" in node && node.img))
    throw new Error("a diagram with an image is not drawn");
  count += 1;
  const holder = hiddenHolder();
  const id = `novogent-diagram-${count}`;
  const closing = new MutationObserver(() => {
    const frame = holder.querySelector("iframe");
    if (frame) lookInside(closedPage(frame), id);
  });
  closing.observe(holder, { childList: true });
  const lines = mathLines(document);
  document.head.append(lines);
  try {
    const { svg } = await mermaid.render(id, source, holder);
    const html = new DOMParser();
    const frame = html.parseFromString(svg, "text/html").querySelector("iframe");
    const encoded = frame?.getAttribute("src")?.split(";base64,")[1] ?? "";
    const bytes = Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0));
    const root = html
      .parseFromString(new TextDecoder().decode(bytes), "text/html")
      .querySelector("svg");
    if (!root) throw new Error("Mermaid drew no picture");
    if (root.querySelector("math")) root.append(mathLines(root.ownerDocument));
    return root;
  } finally {
    closing.disconnect();
    Reflect.deleteProperty(document, "querySelector");
    Reflect.deleteProperty(document, "getElementById");
    lines.remove();
    holder.remove();
  }
}

/**
 * Lets the page's own lookups find the drawing `id` in its frame until `render` ends: Mermaid's
 * git graph, event model and coloured arrowheads look only in the page, at the `sandbox` level too.
 */
function lookInside(page: Document, id: string): void {
  document.querySelector = (selector: string) =>
    Document.prototype.querySelector.call(document, selector) ??
    (selector.startsWith(`[id="${id}`) ? page.querySelector(selector) : null);
  document.getElementById = (name: string) =>
    Document.prototype.getElementById.call(document, name) ??
    (name.startsWith(id) ? page.getElementById(name) : null);
}

/**
 * The picture's box as `x y width height`, grown to everything it drew: Mermaid leaves some of
 * its own drawing outside the box it gives, such as a pie's title longer than half the pie and
 * its legend, which a picture then cuts off. It is measured in the page, where the text has a size.
 */
function drawnBox(root: Element): [number, number, number, number] {
  const given = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const [x = 0, y = 0, width = 0, height = 0] = given.every(Number.isFinite) ? given : [];
  const holder = hiddenHolder();
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  holder.append(frame);
  try {
    const page = closedPage(frame);
    const live = page.importNode(root, true) as SVGSVGElement;
    page.body.append(live);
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
 * Draws a Mermaid diagram as an SVG picture. Mermaid runs at its `sandbox` level (labels sanitized,
 * no click handlers), labels are SVG text in a system font a picture can use, and a source a Bot
 * wrote cannot change that level from inside the diagram.
 */
export function drawDiagram(source: string, colours: DiagramColours): Promise<DrawnDiagram> {
  const picture = last.then(() => draw(source, colours));
  last = picture.catch(() => undefined);
  return picture;
}

async function draw(source: string, colours: DiagramColours): Promise<DrawnDiagram> {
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
    securityLevel: "sandbox",
    secure: OWN_SETTINGS,
    dompurifyConfig: TEXT_MARKUP,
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
  const root = await render(source);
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
