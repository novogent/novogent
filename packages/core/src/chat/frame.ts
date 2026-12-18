import * as tokens from "@novogent/tokens";

// A page a Bot wrote, drawn where it can never act as the person (ADR-025): a reply's live preview
// or view and a page of the working folder. Every host (a web frame, a phone's web view) loads the
// document built here; a host only resolves the theme's colours and relays what the bridge posts.

/** The colours a page gets, by the names Hermes teaches Bots and the kit's own, each from a token. */
export const FRAME_COLORS = {
  "--background": "--ng-bg",
  "--foreground": "--ng-ink",
  "--muted-foreground": "--ng-ink-2",
  "--accent": "--ng-accent",
  "--border": "--ng-line-strong",
  "--card": "--ng-elevated",
  "--chart-1": "--ng-data-1",
  "--chart-2": "--ng-data-2",
  "--chart-3": "--ng-data-3",
  "--chart-4": "--ng-data-4",
  "--chart-5": "--ng-data-5",
  "--chart-6": "--ng-data-6",
  "--chart-7": "--ng-data-7",
  "--chart-8": "--ng-data-8",
  "--subtle": "--ng-ink-3",
  "--line": "--ng-line",
  "--fill": "--ng-fill-1",
  "--success": "--ng-success",
  "--success-soft": "--ng-success-soft",
  "--danger": "--ng-danger",
  "--danger-soft": "--ng-danger-soft",
} as const;
export type FrameColor = keyof typeof FRAME_COLORS;

/** The theme a host hands a page: each colour as the host resolved its token, and the text's font. */
export interface FrameTheme {
  scheme: "light" | "dark";
  colors: Record<FrameColor, string>;
  font: string;
}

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
    `html,body{margin:0;padding:0;color:var(--foreground);font-family:${theme.font};}` +
    `body{background:transparent;}${css}</style>`
  );
}

/** `page` with `head` placed where a browser keeps standards mode. */
export function framed(page: string, head: string): string {
  const at = (pattern: RegExp) => {
    const match = pattern.exec(page);
    return match ? match.index + match[0].length : -1;
  };
  const inHead = at(/<head(?:\s[^>]*)?>/i);
  if (inHead >= 0) return page.slice(0, inHead) + head + page.slice(inHead);
  const inHtml = at(/<html(?:\s[^>]*)?>/i);
  if (inHtml >= 0) return `${page.slice(0, inHtml)}<head>${head}</head>${page.slice(inHtml)}`;
  const doctype = at(/^\s*<!doctype[^>]*>/i);
  if (doctype >= 0) return `${page.slice(0, doctype)}<head>${head}</head>${page.slice(doctype)}`;
  return `<!doctype html><html><head>${head}</head><body>${page}</body></html>`;
}

const px = (value: number) => `${value}px`;
const text = (size: readonly [number, number]) =>
  `font-size:${px(size[0])};line-height:${px(size[1])};`;

/**
 * Novogent's look for a page that wants it, as classes a Bot may use and never must: cards on the
 * ground, a figure with its label, a change as a good or bad pill, and a table of figures.
 */
export const FRAME_KIT_CSS = [
  `.ng-stack{display:flex;flex-direction:column;gap:12px;}`,
  `.ng-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;}`,
  `.ng-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,180px),1fr));}`,
  `.ng-card{box-sizing:border-box;min-width:0;display:flex;flex-direction:column;gap:6px;padding:16px;border-radius:${px(tokens.radius["3xl"])};background:var(--card);}`,
  `.ng-label{${text(tokens.type.touch.footnote)}font-weight:500;color:var(--muted-foreground);}`,
  `.ng-note{${text(tokens.type.touch.caption)}color:var(--subtle);}`,
  `.ng-figure{${text(tokens.type.touch.large)}font-weight:600;font-variant-numeric:tabular-nums;}`,
  `.ng-up,.ng-down,.ng-flat{display:inline-flex;align-items:center;gap:2px;width:fit-content;padding:2px 8px;border-radius:999px;${text(tokens.type.touch.caption)}font-weight:500;font-variant-numeric:tabular-nums;}`,
  `.ng-up{background:var(--success-soft);color:var(--success);}`,
  `.ng-down{background:var(--danger-soft);color:var(--danger);}`,
  `.ng-flat{background:var(--fill);color:var(--muted-foreground);}`,
  `.ng-scroll{overflow-x:auto;}`,
  `.ng-table{width:100%;border-collapse:collapse;${text(tokens.type.touch.subhead)}}`,
  `.ng-table th{padding:8px 12px;border-bottom:1px solid var(--line);text-align:start;white-space:nowrap;${text(tokens.type.touch.footnote)}font-weight:500;color:var(--muted-foreground);}`,
  `.ng-table td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:middle;}`,
  `.ng-table tr:last-child td{border-bottom:0;}`,
  `.ng-num{text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums;}`,
  `.ng-thumb{width:44px;height:44px;flex:none;object-fit:cover;border-radius:${px(tokens.radius.lg)};background:var(--fill);}`,
].join("");

/** A message the bridge posts to its host, read from the frame's object or a web view's string. */
export type FrameMessage =
  | { type: "novogent:height"; token: string; height: number }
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
  if (typeof message.token !== "string") return null;
  if (message.type === "novogent:height" && typeof message.height === "number")
    return Number.isFinite(message.height)
      ? { type: message.type, token: message.token, height: message.height }
      : null;
  if (
    message.type === "novogent:send" &&
    typeof message.id === "number" &&
    typeof message.prompt === "string"
  )
    return { type: message.type, token: message.token, id: message.id, prompt: message.prompt };
  return null;
}

/** The host's answer to prompt `id`, for the bridge of the frame with `token`. */
export const frameAck = (token: string, id: number, ack: FrameAck) => ({
  type: "novogent:ack" as const,
  token,
  id,
  ack,
});

/** JSON a script can hold: nothing in it can close the script or end a line of it. */
const scriptJson = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

/**
 * The page's script: it reports the content's height, carries `window.hermes.send` and
 * `data-hermes-send` clicks out tagged with the host's token, and gives the page `window.novogent`
 * (the reply's `data`, the person's `locale` and number formats in it). With no `host` to prompt,
 * a send answers undelivered. A web frame posts to its parent and a phone's web view through
 * `ReactNativeWebView`, which carries strings only.
 */
export function frameScript({
  host,
  locale,
  data = null,
}: {
  /** The frame's random token and the longest prompt the host accepts. */
  host: { token: string; maxLength: number } | null;
  locale: string;
  data?: unknown;
}): string {
  const script = `(function(){
var T=${scriptJson(host?.token ?? null)},L=${scriptJson(locale)},last=0,seq=0,waiting={};
function post(m){if(T===null)return false;m.token=T;var w=window.ReactNativeWebView;
if(w&&w.postMessage){w.postMessage(JSON.stringify(m));return true;}
if(parent!==window){parent.postMessage(m,"*");return true;}return false;}
function size(){var b=document.body,h=Math.ceil(Math.max(document.documentElement.scrollHeight,b?b.scrollHeight:0));
if(Math.abs(h-last)>1){last=h;post({type:"novogent:height",height:h});}}
new ResizeObserver(size).observe(document.documentElement);
document.addEventListener("DOMContentLoaded",function(){size();if(document.body)new ResizeObserver(size).observe(document.body);});
addEventListener("load",size);
function receive(e){var d=e.data;if(typeof d==="string"){try{d=JSON.parse(d);}catch(x){return;}}
if(!d||d.token!==T||d.type!=="novogent:ack")return;var w=waiting[d.id];if(w){delete waiting[d.id];w(d.ack);}}
addEventListener("message",receive);document.addEventListener("message",receive);
function send(p){return new Promise(function(r){var id=++seq;waiting[id]=r;
if(!post({type:"novogent:send",id:id,prompt:String(p==null?"":p)})){delete waiting[id];r({ok:false,error:"undelivered"});}});}
window.hermes={send:send,maxLength:${host?.maxLength ?? 0}};
document.addEventListener("click",function(e){var el=e.target&&e.target.closest?e.target.closest("[data-hermes-send]"):null;
if(el){e.preventDefault();send(el.getAttribute("data-hermes-send"));}});
function nf(o){try{return new Intl.NumberFormat(L,o);}catch(x){return new Intl.NumberFormat(undefined,o);}}
window.novogent={data:${scriptJson(data)},locale:L,format:{
number:function(v,d){return nf({maximumFractionDigits:d==null?2:d}).format(v);},
money:function(v,c){return nf({style:"currency",currency:c}).format(v);},
percent:function(v,d){return nf({style:"percent",maximumFractionDigits:d==null?1:d}).format(v/100);},
compact:function(v){return nf({notation:"compact",maximumFractionDigits:1}).format(v);},
date:function(v){return new Intl.DateTimeFormat(L,{dateStyle:"medium"}).format(new Date(v));}}};
})();`;
  return `<script>${script}</script>`;
}
