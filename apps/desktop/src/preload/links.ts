/** Targets that stay in the document's own window. */
const HERE: ReadonlySet<string> = new Set(["", "_self", "_parent", "_top"]);

/** An SVG link keeps its address and target in an object. */
const textOf = (value: string | SVGAnimatedString): string =>
  typeof value === "string" ? value : value.baseVal;

type Link = HTMLAnchorElement | HTMLAreaElement | SVGAElement;

const isLink = (target: EventTarget): target is Link =>
  target instanceof Element && target.matches("a[*|href], area[href]");

/** The address of the link a click opens in a window of its own, or null. */
export function newWindowLink(event: MouseEvent): string | null {
  const link = event.composedPath().find(isLink);
  if (!link || (event.type === "auxclick" && event.button !== 1)) return null;
  const target =
    textOf(link.target) || document.querySelector("base[target]")?.getAttribute("target") || "";
  const apart = event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey;
  if (!apart && HERE.has(target.toLowerCase())) return null;
  const href = textOf(link.href);
  return URL.canParse(href, document.baseURI) ? new URL(href, document.baseURI).href : null;
}
