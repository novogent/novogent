import { APP_UPLOAD_LIMITS } from "@novogent/api/schemas/apps";

import type { AppHostMessage } from "./bridge.ts";

// How a phone draws a company app (ADR-028). Its web view holds one small page of Novogent's own, the
// carrier, and the app's page stands in a sandboxed frame inside it, exactly as in a browser: without
// an origin, a cookie or a way to the web view around it. The carrier hands messages between the
// frame's private port and the phone, where only text crosses, so a file goes as base64 beside its
// message. Each message between the carrier and the phone carries a token the app's page cannot read:
// on some phones a frame can call the web view's own door, and what it says there is dropped.

/** What an app's page may do on every client: run scripts, submit, open links, save files. */
export const APP_SANDBOX =
  "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";

/** A file on its way between the phone and the app's page. */
export interface CarriedFile {
  name: string;
  type: string;
  /** Its bytes in base64. */
  data: string;
}

/** What the carrier tells the phone. */
export type CarrierMessage =
  /** The app's address loaded something that is not the app: an error, or a page that ended. */
  | { kind: "broken" }
  /** A message of the app's page, for `createAppHost`; a file it carries stands beside it. */
  | { kind: "app"; message: Record<string, unknown>; file: CarriedFile | null };

const attribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** JSON a script can hold: nothing in it can close the script. */
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * The carrier for the app served at `url` of the server at `origin`. A web view draws it as a page of
 * that origin, which is where the server lets an app's page stand. Its policy lets the frame show the
 * app's own version and nothing else, so the app cannot lead it to another page.
 */
export function appCarrier({
  origin,
  url,
  search,
  title,
  token,
}: {
  origin: string;
  /** The app's address from `apps.open`, relative to the server. */
  url: string;
  /** What the page is asked for with: the scheme and the app's page. */
  search: { scheme: "light" | "dark"; page: string };
  title: string;
  token: string;
}): string {
  const folder = `${origin}${url}`;
  // A policy cannot name an IPv6 address; the scheme is the closest it can write.
  const frames = new URL(origin).host.startsWith("[") ? new URL(origin).protocol : folder;
  const address = `${folder}?scheme=${search.scheme}&page=${encodeURIComponent(search.page)}`;
  return (
    `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
    `script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src ${attribute(frames)}">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="${search.scheme}">` +
    `<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}iframe{display:block;width:100%;height:100%;border:0}</style>` +
    `<iframe id="app" title="${attribute(title)}" sandbox="${APP_SANDBOX}" allow="fullscreen *; clipboard-write" referrerpolicy="no-referrer"></iframe>` +
    `<script>${carrierScript(token, address)}</script>`
  );
}

const carrierScript = (token: string, address: string) => `(function(){
var T=${inScript(token)},MAX=${APP_UPLOAD_LIMITS.fileBytes},F=document.getElementById("app"),port=null;
function say(m){m.token=T;window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function refuse(m,code,text){if(typeof m.id==="number")port.postMessage({type:"novogent:result",id:m.id,ok:false,error:{code:code,message:text}});
else say({message:{type:"novogent:problem",kind:"error",message:text}});}
function tell(m,f){try{say({message:m,file:f});}catch(x){refuse(m,"BAD_REQUEST","Only what JSON can hold reaches the app: "+x);}}
function out(e){var m=e.data;if(!m||typeof m!=="object"||m.type==="novogent:ready")return;
if(!(m.file instanceof Blob))return tell(m);
var file=m.file,rest=Object.assign({},m);delete rest.file;
if(file.size>MAX)return refuse(m,"PAYLOAD_TOO_LARGE","A file holds at most "+MAX/1048576+" MB.");
var r=new FileReader();r.onerror=function(){refuse(m,"BAD_REQUEST","The file could not be read.");};
r.onload=function(){tell(rest,{name:String(m.name||""),type:file.type,data:String(r.result).split(",")[1]||""});};r.readAsDataURL(file);}
function open(f){var b=atob(f.data),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new File([a],f.name,{type:f.type});}
function take(e){if(!port||typeof e.data!=="string")return;var d;try{d=JSON.parse(e.data);}catch(x){return;}
if(!d||d.token!==T)return;if(d.file)d.message.value=open(d.file);port.postMessage(d.message);}
window.addEventListener("message",function(e){
if(port||e.source!==F.contentWindow||e.origin!=="null"||!e.data||e.data.type!=="novogent:ready"||e.ports.length!==1)return take(e);
port=e.ports[0];port.onmessage=out;tell({type:"novogent:ready"});});
document.addEventListener("message",take);
F.addEventListener("load",function(){setTimeout(function(){if(!port)say({broken:true});},500);});
F.src=${inScript(address)};
})();`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The carrier's message in `text`, or null for one that does not carry `token`. */
export function readCarrier(text: string, token: string): CarrierMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.token !== token) return null;
  if (value.broken === true) return { kind: "broken" };
  if (!isRecord(value.message)) return null;
  const { file } = value;
  const carried =
    isRecord(file) &&
    typeof file.name === "string" &&
    typeof file.type === "string" &&
    typeof file.data === "string"
      ? { name: file.name, type: file.type, data: file.data }
      : null;
  return { kind: "app", message: value.message, file: carried };
}

/** What the phone hands the carrier: a message for the app's page, with `file` as its value. */
export const carrierPost = (token: string, message: AppHostMessage, file?: CarriedFile) => ({
  token,
  message,
  ...(file ? { file } : {}),
});
