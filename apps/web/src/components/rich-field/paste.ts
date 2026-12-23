import { hasFormatting } from "@novogent/core";
import { gfm } from "@joplin/turndown-plugin-gfm";
import TurndownService from "turndown";

const service = new TurndownService({
  headingStyle: "atx",
  bulletListMarker: "-",
  codeBlockStyle: "fenced",
  emDelimiter: "*",
  hr: "---",
});
service.use(gfm);
service.remove(["script", "style", "title", "head", "noscript"]);
// The words arrive as they were copied: a backslash before each sign would reach the Bot.
service.escape = (text) => text;
// Its own rule pads the sign to four columns.
service.addRule("item", {
  filter: "li",
  replacement: (content, node, options) => {
    const list = node.parentElement;
    const ordered = list?.nodeName === "OL";
    const index = list ? [...list.children].indexOf(node as Element) : 0;
    const start = Number(list?.getAttribute("start") ?? 1);
    const sign = ordered ? `${start + index}. ` : `${options.bulletListMarker} `;
    const body = content
      .trim()
      .replace(/\n{2,}/g, "\n")
      .replace(/\n/g, `\n${" ".repeat(sign.length)}`);
    return `${sign}${body}${node.nextSibling ? "\n" : ""}`;
  },
});
// A picture is not brought along: its address would only be a line of noise.
service.addRule("picture", { filter: "img", replacement: () => "" });

const weightOf = (style: string) => /font-weight:\s*(\w+)/i.exec(style)?.[1] ?? "";
const isBold = (style: string) => /^(?:bold|[6-9]00)$/i.test(weightOf(style));

/** Word processors say bold and italic in styles, and wrap the whole copy in a `<b>` that is not. */
function readStyles(body: HTMLElement): void {
  for (const element of body.querySelectorAll<HTMLElement>("b[style], strong[style]"))
    if (/^(?:normal|[1-5]00)$/i.test(weightOf(element.getAttribute("style") ?? "")))
      element.replaceWith(...element.childNodes);
  for (const element of body.querySelectorAll<HTMLElement>("span[style]")) {
    const style = element.getAttribute("style") ?? "";
    if (!element.textContent?.trim() || element.closest("h1,h2,h3,h4,h5,h6,pre,code")) continue;
    if (/font-style:\s*italic/i.test(style)) wrap(element, "em");
    if (isBold(style) && !element.closest("b,strong")) wrap(element, "strong");
  }
}
function wrap(element: HTMLElement, tag: "em" | "strong"): void {
  const around = element.ownerDocument.createElement(tag);
  around.append(...element.childNodes);
  element.append(around);
}

const FORMATTED = "strong,b,em,i,del,s,ul,ol,table,blockquote,pre,code,h1,h2,h3,h4,h5,h6,a[href]";

/**
 * What a paste puts in the field, as Markdown. Text that is Markdown already goes in as it is;
 * formatted text becomes Markdown; anything else is its plain words. A code editor copies its
 * colours as markup, which is no formatting.
 */
export function pastedMarkdown(plain: string, html: string): string {
  const text = plain.replace(/\r\n?/g, "\n");
  if (!html || hasFormatting(text)) return text;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  readStyles(body);
  if (!body.querySelector(FORMATTED)) return text;
  const rich = service
    .turndown(body)
    .replace(/[ \t]+$/gm, "")
    .trim();
  return rich && hasFormatting(rich) ? rich : text;
}

/** A table and a code block end at the line after them, where the person writes on. */
export function closedPaste(text: string): string {
  const last = text.trimEnd().split("\n").at(-1) ?? "";
  if (/^\s*\|.*\|\s*$/.test(last)) return `${text.trimEnd()}\n\n`;
  return /^\s*(?:```|~~~)\s*$/.test(last) ? `${text.trimEnd()}\n` : text;
}
