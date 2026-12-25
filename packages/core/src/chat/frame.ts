import { pageFindingsSchema, type PageFindings } from "@novogent/api/schemas/pages";
import { fontStack, PAGE_FONTS, type FrameColor, type PageFontFamily } from "@novogent/tokens/page";

import { readerZone } from "../reader-clock.ts";
import { CHECK_SCRIPT } from "./frame-check.ts";
import { HTML_TAG } from "./html-tag.ts";
import { POINT_SCRIPT } from "./point-script.ts";
import { readPoint, type PointCommand, type PointReport } from "./point.ts";

// A page a Bot wrote, drawn where it can never act as the person (ADR-025): a reply's live preview
// or view and a page of the working folder. Every host (a web frame, a phone's web view) loads the
// document built here; a host resolves the theme's colours, sends the fonts and relays the bridge.

/** The theme a host hands a page: each colour as the host resolved its token. */
export interface FrameTheme {
  scheme: "light" | "dark";
  colors: Record<FrameColor, string>;
}

const [SANS] = PAGE_FONTS;

/**
 * The page's head: the theme first, so the page's own styles win, then `css`. The ground is the
 * app's own rather than transparent, as a contrast checker reads a transparent frame as white.
 */
export function frameHead(theme: FrameTheme, css = ""): string {
  const colors = Object.entries(theme.colors)
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  return (
    `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<style>:root{color-scheme:${theme.scheme};${colors}}html{background:var(--background);}` +
    `html,body{margin:0;padding:0;color:var(--foreground);font-family:${fontStack(SANS)};}` +
    `body{background:transparent;}${css.replace(/<\/(?=style)/gi, "<\\/")}</style>`
  );
}

// Every scan of a page's tags stops at the next `<`: a page of unclosed tags must not have each one
// read to its end, which holds the reader's tab.

/** `page` with `head` placed first in its head, in a document a browser draws in standards mode. */
export function framed(page: string, head: string): string {
  const at = (pattern: RegExp) => {
    const match = pattern.exec(page);
    return match ? match.index + match[0].length : -1;
  };
  const doctype = at(/^\s*<!doctype[^<>]*>/i);
  // In quirks mode a body is as tall as its frame, so the frame could never shrink to its content.
  const standards = doctype >= 0 ? "" : "<!doctype html>";
  const inHead = at(/<head(?:\s[^<>]*)?>/i);
  if (inHead >= 0) return standards + page.slice(0, inHead) + head + page.slice(inHead);
  const inHtml = at(/<html(?:\s[^<>]*)?>/i);
  if (inHtml >= 0)
    return `${standards}${page.slice(0, inHtml)}<head>${head}</head>${page.slice(inHtml)}`;
  if (doctype >= 0) return `${page.slice(0, doctype)}<head>${head}</head>${page.slice(doctype)}`;
  return `<!doctype html><html><head>${head}</head><body>${page}</body></html>`;
}

const ASIDE = `media=print onload=this.media=&quot;all&quot;`;

/**
 * `page` with the sheets its own styles import from the web loaded by links before each style. It
 * reads forward only, as `textElements` does in packages/api/src/apps/markup.ts for the server.
 */
function importsAside(page: string): string {
  const open = /<style\b/gi;
  const close = /<\/style>/gi;
  let out = "";
  let at = 0;
  for (let found = open.exec(page); found; found = open.exec(page)) {
    const start = page.indexOf(">", found.index) + 1;
    close.lastIndex = start;
    const end = start > 0 ? close.exec(page)?.index : undefined;
    if (end === undefined) break;
    const links: string[] = [];
    const rest = page
      .slice(start, end)
      .replace(
        /@import\s+(?:url\(\s*)?(["']?)((?:https?:)?\/\/[^"')\s]+)\1\s*(?:\)\s*)?;/gi,
        (_rule, _quote, href: string) => {
          links.push(`<link rel=stylesheet href="${href}" ${ASIDE}>`);
          return "";
        },
      );
    out += page.slice(at, found.index) + links.join("") + page.slice(found.index, start) + rest;
    at = open.lastIndex = end;
  }
  return out + page.slice(at);
}

/**
 * `page` with the style sheets it loads from the web applied when they arrive. As written, one
 * address that never answers, as a font service behind a filter, keeps the whole page blank.
 */
function unblocked(page: string): string {
  return importsAside(page).replace(/<link\b[^<>]*>/gi, (link) =>
    /\brel\s*=\s*["']?stylesheet\b/i.test(link) &&
    /\bhref\s*=\s*["']?(?:https?:)?\/\//i.test(link) &&
    !/\bmedia\s*=/i.test(link)
      ? `<link ${ASIDE}${link.slice("<link".length)}`
      : link,
  );
}

const px = (value: number) => `${value}px`;

/** The room between a card's edge and what it holds. */
const PADDING = 20;
/** The narrowest and the widest card a page may ask for. */
const MIN_WIDTH = 240;
const MAX_WIDTH = 960;

/**
 * Where the page's content starts. The frame is a card, so its padding holds against a page that
 * resets its body; a page that draws its own card, runs to the edges (a map, a photo) or lays out
 * several cards says so with `data-surface` on its root.
 */
const SURFACE_CSS = [
  `html>body{box-sizing:border-box;padding:${px(PADDING)};}`,
  `html>body:has(>[data-surface]),html>body[data-surface="bleed"],html>body[data-surface="canvas"]{padding:0;}`,
  `body>[data-surface="card"]{box-sizing:border-box;padding:${px(PADDING)};}`,
  `html:has(>body[data-surface="canvas"],>body>[data-surface="canvas"]){background:var(--card);}`,
].join("");

/**
 * The width in pixels a page asks its card to stop at with `data-width`, so a widget about one
 * figure is not stretched over a wide chat; null for one that takes the whole column.
 */
export function pageWidth(page: string): number | null {
  const asked = /<[a-z][^<>]*\sdata-width\s*=\s*["']?(\d{3,4})\b/i.exec(page)?.[1];
  return asked ? Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Number(asked))) : null;
}

/** One file of a font for a page, with the characters it draws. */
export interface PageFontFace {
  family: PageFontFamily;
  weight: string;
  unicodeRange: string;
  /** What the file holds, or a CSS `url(data:…)` where only text crosses, as to a web view. */
  bytes: ArrayBuffer | string;
}

/** A message the bridge posts to its host, read from the frame's object or a web view's string. */
export type FrameMessage =
  | { type: "novogent:ready"; token: string }
  | { type: "novogent:height"; token: string; height: number }
  | { type: "novogent:check"; token: string; findings: PageFindings }
  | (PointReport & { token: string })
  | { type: "novogent:send"; token: string; id: number; prompt: string };

/** What the host answers a prompt with: whether it reached the Bot, or why not. */
export type FrameAck =
  | { ok: true }
  | { ok: false; error: "invalid" | "too_long" | "undelivered"; maxLength?: number }
  | { ok: false; error: "throttled"; retryAfterMs: number };

/** The bridge's message in `data`, or null for anything else a page could post. */
export function readFrameMessage(data: unknown): FrameMessage | null {
  let value = data;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (typeof value !== "object" || value === null) return null;
  const message = value as Record<string, unknown>;
  const { token } = message;
  if (typeof token !== "string") return null;
  switch (message.type) {
    case "novogent:ready":
      return { type: message.type, token };
    case "novogent:height":
      return typeof message.height === "number" && Number.isFinite(message.height)
        ? { type: message.type, token, height: message.height }
        : null;
    case "novogent:check": {
      const findings = pageFindingsSchema.safeParse(message.findings);
      return findings.success ? { type: message.type, token, findings: findings.data } : null;
    }
    case "novogent:send":
      return typeof message.id === "number" && typeof message.prompt === "string"
        ? { type: message.type, token, id: message.id, prompt: message.prompt }
        : null;
    default: {
      const report = readPoint(message);
      return report && { ...report, token };
    }
  }
}

/** The host's answer to prompt `id`, for the bridge of the frame with `token`. */
export const frameAck = (token: string, id: number, ack: FrameAck) => ({
  type: "novogent:ack" as const,
  token,
  id,
  ack,
});

/** The fonts a host hands the frame with `token` once it is ready. */
export const frameFonts = (token: string, fonts: PageFontFace[]) => ({
  type: "novogent:fonts" as const,
  token,
  fonts,
});

/** The host's `command` for the picker of the frame with `token`. */
export const framePoint = (token: string, command: PointCommand) => ({ ...command, token });

/** JSON a script can hold: nothing in it can close the script or end a line of it. */
const scriptJson = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

interface FrameHost {
  /** The frame's random token, which every message between it and its host carries. */
  token: string;
  /** The longest prompt the host accepts. */
  maxLength: number;
  /** Whether the host wants to hear how the page came out (`novogent:check`). */
  checks: boolean;
}

/**
 * The page's script: it reports the content's height, takes the fonts its host sends, carries
 * `window.hermes.send` and `data-hermes-send` clicks out tagged with the host's token, and gives
 * the page `window.novogent`: the reply's `data`, the person's `locale` and `timeZone` with formats in them,
 * and `html`, a template tag that escapes every value but another template's markup. While the
 * person points at a part of the page (./point.ts), the picker holds their presses back from it.
 * A web frame posts to its parent and a phone's web view through `ReactNativeWebView`, which
 * carries strings only. A page whose height follows its frame's (`100vh` beside padding) would grow
 * without end, so the height from before it did holds.
 */
function frameScript(
  host: FrameHost,
  scheme: FrameTheme["scheme"],
  locale: string,
  data: unknown,
): string {
  const script = `(function(){
var T=${scriptJson(host.token)},L=${scriptJson(locale)},Z=${scriptJson(readerZone())},DAY=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,S=${scriptJson(scheme)},D=document,R=D.documentElement,seq=0,waiting={};
R.setAttribute("data-scheme",S);
function post(m){m.token=T;var w=window.ReactNativeWebView;
if(w&&w.postMessage){w.postMessage(JSON.stringify(m));return true;}
if(parent!==window){parent.postMessage(m,"*");return true;}return false;}
var last=0,floor=0,wide=0,steps=0,first=0,held=false;
function tall(){var r=Math.ceil(R.getBoundingClientRect().height),s=R.scrollHeight;
if(innerWidth!==wide){wide=innerWidth;floor=0;}
if(s>innerHeight+1&&s>r+1)floor=s;return Math.max(r,floor);}
function size(){if(held)return;var h=tall();if(Math.abs(h-last)>1){last=h;post({type:"novogent:height",height:h});}}
addEventListener("resize",function(){if(held)return;
if(innerWidth===wide&&tall()-last>1){if(!steps++)first=last;
if(steps>2){held=true;post({type:"novogent:height",height:first});return;}}else steps=0;size();});
new ResizeObserver(size).observe(R);
D.addEventListener("DOMContentLoaded",function(){size();if(D.body)new ResizeObserver(size).observe(D.body);});
addEventListener("load",size);
${POINT_SCRIPT}
var point=pointer(post);
function receive(e){var d=e.data;if(typeof d==="string"){try{d=JSON.parse(d);}catch(x){return;}}
if(!d||d.token!==T)return;
if(d.type==="novogent:fonts"){d.fonts.forEach(function(f){try{D.fonts.add(new FontFace(f.family,f.bytes,{weight:f.weight,unicodeRange:f.unicodeRange}));}catch(x){}});
D.fonts.ready.then(size);return;}
if(d.type==="novogent:point"){point(d);return;}
if(d.type!=="novogent:ack")return;var w=waiting[d.id];if(w){delete waiting[d.id];w(d.ack);}}
addEventListener("message",receive);D.addEventListener("message",receive);
function send(p){return new Promise(function(r){var id=++seq;waiting[id]=r;
if(!post({type:"novogent:send",id:id,prompt:String(p==null?"":p)})){delete waiting[id];r({ok:false,error:"undelivered"});}});}
window.hermes={send:send,maxLength:${host.maxLength}};
D.addEventListener("click",function(e){var el=e.target&&e.target.closest?e.target.closest("[data-hermes-send]"):null;
if(el){e.preventDefault();send(el.getAttribute("data-hermes-send"));}});
function nf(o){try{return new Intl.NumberFormat(L,o);}catch(x){return new Intl.NumberFormat(undefined,o);}}
${HTML_TAG}
window.novogent={data:${scriptJson(data)},locale:L,timeZone:Z,html:html,format:{
number:function(v,d){return nf({maximumFractionDigits:d==null?2:d}).format(v);},
money:function(v,c){return nf({style:"currency",currency:c,trailingZeroDisplay:"stripIfInteger"}).format(v);},
percent:function(v,d){return nf({style:"percent",maximumFractionDigits:d==null?1:d}).format(v/100);},
compact:function(v){return nf({notation:"compact",maximumFractionDigits:1}).format(v);},
date:function(v){return new Intl.DateTimeFormat(L,{dateStyle:"medium",timeZone:DAY.test(v)?"UTC":Z}).format(new Date(v));}}};
${host.checks ? `(${CHECK_SCRIPT})(function(f){f.scheme=S;post({type:"novogent:check",findings:f});});` : ""}
post({type:"novogent:ready"});
})();`;
  return `<script>${script}</script>`;
}

/**
 * The document a host draws for a Bot's `page`: the theme, `css` (the Tailwind classes and icons the
 * server compiled for it), the card it sits in and its script, then the page.
 * With `surface: "page"` a whole HTML document keeps its own edges, as on the Files page.
 */
export function pageDocument({
  page,
  css,
  theme,
  surface = "card",
  host,
  locale,
  data = null,
}: {
  page: string;
  css: string;
  theme: FrameTheme;
  surface?: "card" | "page";
  host: FrameHost;
  locale: string;
  data?: unknown;
}): string {
  const whole = surface === "page" && /<(?:!doctype|html|body)\b/i.test(page);
  const head = frameHead(theme, css + (whole ? "" : SURFACE_CSS));
  return framed(unblocked(page), head + frameScript(host, theme.scheme, locale, data));
}
