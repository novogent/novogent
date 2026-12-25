import { wordFrameMessageSchema, type WordFrameMessage } from "@novogent/api/schemas/word-frame";

import { framed, frameHead, type FrameTheme } from "../chat/frame.ts";
import { dateFormat } from "../reader-clock.ts";

/**
 * A workbook's cells as a spreadsheet shows them: dates and times as written there, numbers without
 * grouping.
 */
export function cellText(
  language: string,
  words: { yes: string; no: string },
): (value: unknown) => string {
  const numbers = new Intl.NumberFormat(language, {
    useGrouping: false,
    maximumFractionDigits: 10,
  });
  // The file stores a wall-clock time, which the reader hands over as that time in UTC.
  const day = dateFormat(language, { dateStyle: "medium", timeZone: "UTC" });
  const moment = dateFormat(language, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  return (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number") return numbers.format(value);
    if (typeof value === "boolean") return value ? words.yes : words.no;
    if (value instanceof Date)
      return value.getUTCHours() || value.getUTCMinutes() || value.getUTCSeconds()
        ? moment.format(value)
        : day.format(value);
    return String(value);
  };
}

const DOCUMENT_CSS =
  "body{padding:20px 24px;font-size:15px;line-height:1.55;overflow-wrap:anywhere}" +
  "h1,h2,h3,h4{line-height:1.25}img{max-width:100%;height:auto}a{color:var(--accent)}" +
  "table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid var(--border);padding:6px 10px;vertical-align:top}";
const MARKED_CSS =
  "::highlight(file-marked){background-color:color-mix(in oklab,var(--accent) 24%,transparent)}";
const locked = (script = "") =>
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'${script}">` +
  `<base target="_blank">`;

/** A place in the document's text, counted over all of it, that a comment marks. */
export interface WordMark {
  id: string;
  start: number;
  end: number;
}

/**
 * The script that lets a document's words be commented on. It posts the document's text, the words
 * selected in it and where the marked ones end, and draws the marks its host sends; `show` brings
 * one of them into view.
 */
const wordScript = (token: string) => `<script nonce="${token}">(function(){
var T="${token}",D=document,held=false,ranges=[];
function post(m){m.token=T;parent.postMessage(m,"*");}
function runs(){var w=D.createTreeWalker(D.body,4),out=[],n;while((n=w.nextNode()))out.push(n);return out;}
function pick(){var s=getSelection();
if(!s||s.isCollapsed||!s.rangeCount){post({type:"novogent:picked",picked:null});return;}
var r=s.getRangeAt(0),b=D.createRange();b.selectNodeContents(D.body);b.setEnd(r.startContainer,r.startOffset);
var start=b.toString().length,box=r.getBoundingClientRect();
post({type:"novogent:picked",picked:{text:s.toString().slice(0,200000),start:start,end:start+r.toString().length,x:box.left,y:box.top,w:box.width,h:box.height}});}
function pins(){post({type:"novogent:pins",pins:ranges.map(function(m){var all=m.range.getClientRects(),last=all[all.length-1];
return last?{id:m.id,x:last.right,y:last.top}:null;}).filter(Boolean)});}
function draw(marks,show){var all=runs();ranges=[];
marks.forEach(function(m){var at=0,r=D.createRange(),open=false;
for(var i=0;i<all.length;i++){var n=all[i],end=at+n.length;
if(!open&&m.start<end){r.setStart(n,m.start-at);open=true;}
if(open&&m.end<=end){r.setEnd(n,m.end-at);ranges.push({id:m.id,range:r});break;}
at=end;}});
if(window.Highlight&&CSS.highlights)CSS.highlights.set("file-marked",new Highlight(...ranges.map(function(m){return m.range;})));
ranges.forEach(function(m){if(m.id===show)scrollBy(0,m.range.getBoundingClientRect().top-innerHeight/2);});
pins();}
addEventListener("message",function(e){var d=e.data;if(e.source!==parent||!d||d.token!==T)return;
if(d.type==="novogent:marks")draw(d.marks,d.show);
if(d.type==="novogent:clear")getSelection().removeAllRanges();});
D.addEventListener("pointerdown",function(){held=true;});
["pointerup","pointercancel"].forEach(function(name){addEventListener(name,function(){held=false;requestAnimationFrame(pick);});});
D.addEventListener("selectionchange",function(){if(!held||getSelection().isCollapsed)pick();});
["scroll","resize"].forEach(function(name){addEventListener(name,function(){pins();if(!getSelection().isCollapsed)pick();});});
D.addEventListener("DOMContentLoaded",function(){post({type:"novogent:words",text:runs().map(function(n){return n.data;}).join("")});});
})();</script>`;

/**
 * A Word document's own markup as a page of its own, whose content policy loads nothing but its own
 * pictures and runs no script; a link opens outside it. With `marking`, a name only the host knows,
 * the policy lets Novogent's own script in, by that name alone, so its words can be commented on.
 */
export const wordPage = (html: string, theme: FrameTheme, marking?: string): string =>
  framed(
    html,
    marking
      ? locked(`; script-src 'nonce-${marking}'`) +
          frameHead(theme, DOCUMENT_CSS + MARKED_CSS) +
          wordScript(marking)
      : locked() + frameHead(theme, DOCUMENT_CSS),
  );

/** What a Word document's frame posted, or null for anything else a frame could post. */
export function readWordMessage(data: unknown, token: string): WordFrameMessage | null {
  const message = wordFrameMessageSchema.safeParse(data);
  return message.success && message.data.token === token ? message.data : null;
}

/** The marks a host hands the frame with `token`, and the one to bring into view. */
export const wordMarks = (token: string, marks: readonly WordMark[], show: string | null) => ({
  type: "novogent:marks" as const,
  token,
  marks,
  show,
});

/** Tells the frame with `token` to let its selection go. */
export const wordClear = (token: string) => ({ type: "novogent:clear" as const, token });
