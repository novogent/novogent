import { APP_PROMPT_MAX } from "@novogent/api/schemas/apps";

import { HTML_TAG } from "../chat/html-tag.ts";
import { POINT_SCRIPT } from "../chat/point-script.ts";

/**
 * The bridge the server puts first in an app's page (ADR-028), apart from its host so the server
 * imports no client code. Storage a sandboxed frame lacks is kept in memory and mirrored to the
 * host, `window.novogent` carries the calls, the server part's requests, the prompts and the theme,
 * and an uncaught error is reported once per message. The scheme the page was asked for (`?scheme=`)
 * is on the root as `light` or `dark` before the app draws, so Novogent's tokens follow the person's
 * theme from the first frame rather than the device's. The app's page the person opened (`?page=`)
 * is `novogent.page` from the start too; a later one arrives through `onPage`, never a reload.
 * The frame transfers its reply port only to its parent. Another document navigating this window can
 * neither post on that port nor receive its replies.
 * A phone's web view saves no download, so there (`hello.saves`) the page hands the file over. Its
 * blobs are kept until it lets go of them, since WebKit cannot read one revoked right after a click.
 * Whether the page holds words the person typed and did not save goes to the host (`novogent:typed`),
 * which then keeps the page past a publish: a record, a prompt or a server call that went through saves.
 * `capture` looks for the press here: the press that opened the app counts only for the page around it.
 * While the person points at a part of the page (../chat/point.ts), the picker holds their presses
 * back from the app; it listens before the app's own code does.
 * A live page of a reply published as an app finds what the reply's frame gave it: `html`,
 * `window.hermes.send` and `data-hermes-send`, which go the way `novogent.send` does.
 */
export const APP_BRIDGE = `(function(){
var D=document,R=D.documentElement,seq=0,waiting={},urls={},themed=[],paged=[],watches=[],seen={},made={},helloed,hello=null,port=null,typed=0,told=false;
function post(m){if(port){port.postMessage(m);return true;}return false;}
${POINT_SCRIPT}
var point=pointer(post);
function memory(mirror){var d={};var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},
setItem:function(k,v){k=String(k);v=String(v);d[k]=v;if(mirror)post({type:"novogent:storage",key:k,value:v});},
removeItem:function(k){k=String(k);delete d[k];if(mirror)post({type:"novogent:storage",key:k,value:null});},
clear:function(){Object.keys(d).forEach(function(k){s.removeItem(k);});},key:function(i){return Object.keys(d)[i]||null;}};
Object.defineProperty(s,"length",{get:function(){return Object.keys(d).length;}});s._seed=function(v){Object.keys(v).forEach(function(k){if(!(k in d))d[k]=v[k];});};return s;}
var local=memory(true),session=memory(false);
try{window.localStorage.getItem("novogent");}catch(x){try{Object.defineProperty(window,"localStorage",{value:local,configurable:true});}catch(y){}}
try{window.sessionStorage.getItem("novogent");}catch(x){try{Object.defineProperty(window,"sessionStorage",{value:session,configurable:true});}catch(y){}}
function scheme(s){R.setAttribute("data-scheme",s);R.classList.toggle("dark",s==="dark");R.classList.toggle("light",s==="light");R.style.colorScheme=s;}
var asked=/[?&]scheme=(dark|light)(?:&|$)/.exec(location.search);if(asked)scheme(asked[1]);
var start="",pg=/[?&]page=([^&#]*)/.exec(location.search);if(pg){try{start=decodeURIComponent(pg[1]);}catch(x){}}
function bare(p){return String(p==null?"":p).replace(/^\\/+/,"");}
function turn(p){var n=window.novogent;if(p===n.page)return false;n.page=p;paged.forEach(function(f){try{f(p);}catch(x){}});return true;}
function paint(t){scheme(t.scheme);
Object.keys(t.colors).forEach(function(n){R.style.setProperty(n,t.colors[n]);});themed.forEach(function(f){try{f(t.scheme);}catch(x){}});}
var ready=new Promise(function(r){helloed=r;});
function receive(e){var d=e.data;if(typeof d==="string"){try{d=JSON.parse(d);}catch(x){return;}}if(!d||typeof d.type!=="string")return;
if(d.type==="novogent:hello"){hello=d;local._seed(d.storage||{});paint(d.theme);
(d.fonts||[]).forEach(function(f){try{D.fonts.add(new FontFace(f.family,f.bytes,{weight:f.weight,unicodeRange:f.unicodeRange}));}catch(x){}});
var n=window.novogent;n.app=d.app;n.person=d.person;n.locale=d.locale;n.timeZone=d.timeZone;n.scheme=d.theme.scheme;turn(bare(d.page));if(d.saves)saving();helloed(n);return;}
if(d.type==="novogent:theme"){window.novogent.scheme=d.theme.scheme;paint(d.theme);return;}
if(d.type==="novogent:page"){turn(bare(d.page));return;}
if(d.type==="novogent:point"){point(d);return;}
if(d.type==="novogent:records"){watches.forEach(function(w){if(w.c===d.collection)w.soon();});return;}
if(d.type==="novogent:result"){var w=waiting[d.id];if(!w)return;delete waiting[d.id];
if(d.ok)w[0](d.value);else{var er=new Error(d.error.message);er.code=d.error.code;w[1](er);}}}
function ask(m){return ready.then(function(){return new Promise(function(ok,no){var id=++seq;var s=saves(m),at=typed;
waiting[id]=[s?function(v){if(told&&at===typed&&!(v&&m.type==="novogent:backend"&&v.status>=300)){told=false;post({type:"novogent:typed",on:false});}ok(v);}:ok,no];m.id=id;
if(!post(m)){delete waiting[id];var er=new Error("This page is not open in Novogent.");er.code="UNDELIVERED";no(er);}});});}
function saves(m){return m.type==="novogent:send"||(m.type==="novogent:call"&&m.action==="apps.records.put")||(m.type==="novogent:backend"&&!/^(get|head)$/i.test(m.method));}
addEventListener("input",function(e){if(e.target&&e.target.type==="file")return;typed++;if(!told){told=true;ready.then(function(){if(told)post({type:"novogent:typed",on:true});});}},true);
function call(a,i){return ask({type:"novogent:call",action:String(a),input:i===undefined?null:i});}
function said(b,s){var d=b&&b.detail;if(typeof d==="string"&&d)return d;
if(Array.isArray(d)){var m=d.map(function(x){return x&&x.msg?(Array.isArray(x.loc)?x.loc.join(".")+": ":"")+x.msg:"";}).filter(Boolean).join("; ");if(m)return m;}
return typeof b==="string"&&b?b:"The server part answered "+s;}
function backend(p,o){o=o||{};return ask({type:"novogent:backend",method:String(o.method||"GET"),path:String(p==null?"":p),query:o.query,body:o.body}).then(function(r){
if(r.status>=200&&r.status<300)return r.body;var er=new Error(said(r.body,r.status));
er.code="BACKEND";er.status=r.status;er.body=r.body;throw er;});}
function problem(m){m=String(m||"").slice(0,500);if(!m||seen[m])return;seen[m]=1;post({type:"novogent:problem",kind:"error",message:m});}
addEventListener("error",function(e){problem((e.error&&e.error.stack)||e.message||(e.target&&e.target.src?"Could not load "+e.target.src:""));},true);
addEventListener("unhandledrejection",function(e){var r=e.reason;problem((r&&r.stack)||(r&&r.message)||String(r));});
var DAY=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
function nf(o){try{return new Intl.NumberFormat(window.novogent.locale,o);}catch(x){return new Intl.NumberFormat(undefined,o);}}
function rec(c){return {list:function(o){o=o||{};return call("apps.records.list",{collection:c,person:o.person,after:o.after,limit:o.limit});},
get:function(id){return call("apps.records.get",{collection:c,id:id});},
put:function(data,o){o=o||{};return call("apps.records.put",{collection:c,id:o.id,data:data,revision:o.revision});},
remove:function(id){return call("apps.records.remove",{collection:c,id:id});},
watch:function(f,o){return watch(String(c),f,o||{});}};}
function files(c){c=String(c);return {put:function(f,o){return ask({type:"novogent:upload",collection:c,file:f,name:String((o&&o.name)||(f&&f.name)||"file")});},
list:function(o){o=o||{};return call("apps.files.list",{collection:c,person:o.person,after:o.after,limit:o.limit});},
open:function(id){return ask({type:"novogent:file",file:String(id)});},
url:function(id){id=String(id);if(!urls[id]){urls[id]=ask({type:"novogent:file",file:id}).then(function(f){return URL.createObjectURL(f);});urls[id].catch(function(){delete urls[id];});}return urls[id];},
remove:function(id){return call("apps.files.remove",{id:String(id)}).then(function(r){var u=urls[id];delete urls[id];if(u)u.then(URL.revokeObjectURL,function(){});return r;});}};}
function save(a,e){var h=a.href,own=new URL(".",location.href).href;if(!a.hasAttribute("download")||(!/^(blob|data):/.test(h)&&h.indexOf(own)!==0))return false;
var name=a.getAttribute("download")||(/^(blob|data):/.test(h)?"file":h.split(/[?#]/)[0].split("/").pop())||"file";if(e)e.preventDefault();
(made[h]?Promise.resolve(made[h]):fetch(h).then(function(r){return r.blob();})).then(function(b){post({type:"novogent:save",name:name,file:b});}).catch(function(x){problem("Could not save "+name+": "+x);});return true;}
function saving(){var create=URL.createObjectURL,revoke=URL.revokeObjectURL;
URL.createObjectURL=function(b){var u=create.call(URL,b);if(b instanceof Blob)made[u]=b;return u;};URL.revokeObjectURL=function(u){delete made[u];revoke.call(URL,u);};
var click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.isConnected||!save(this))click.call(this);};
D.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a[download]"):null;if(a&&!e.defaultPrevented)save(a,e);});}
function capture(k){var a=navigator.userActivation;if(a&&!a.isActive){var er=new Error("Call capture from a press, such as a button's click.");er.code="NEEDS_PRESS";return Promise.reject(er);}
return ask({type:"novogent:capture",kind:String(k)});}
function watch(c,f,o){var on=true,busy=false,again=false,timer=null;
function read(){timer=null;if(!on)return;if(busy){again=true;return;}busy=true;
rec(c).list(o).then(function(r){if(on)f(r);},function(e){if(on&&o.onError)o.onError(e);}).catch(function(e){problem((e&&e.stack)||String(e));}).then(function(){
busy=false;if(again){again=false;soon();}});}
function soon(){if(on&&!timer)timer=setTimeout(read,120);}
var one={c:c,soon:soon};if(!watches.some(function(w){return w.c===c;}))follow(c,true);watches.push(one);read();
return function(){if(!on)return;on=false;clearTimeout(timer);watches=watches.filter(function(w){return w!==one;});
if(!watches.some(function(w){return w.c===c;}))follow(c,false);};}
function follow(c,on){ready.then(function(){post({type:"novogent:watch",collection:c,on:on});});}
${HTML_TAG}
window.novogent={data:null,html:html,ready:ready,app:null,person:null,locale:navigator.language,scheme:"light",page:bare(start),call:call,records:rec,files:files,capture:capture,backend:backend,
send:function(p){return ask({type:"novogent:send",prompt:String(p==null?"":p)});},
ask:function(p,o){return ask({type:"novogent:ask",prompt:String(p==null?"":p),schema:o&&o.schema});},
navigate:function(to){post({type:"novogent:navigate",to:String(to)});},
openPage:function(p,o){p=bare(p);if(turn(p))post({type:"novogent:page",page:p,replace:!!(o&&o.replace)});},
onPage:function(f){paged.push(f);return function(){paged=paged.filter(function(g){return g!==f;});};},
storage:{get:function(k){return local.getItem(k);},set:function(k,v){local.setItem(k,v);},remove:function(k){local.removeItem(k);}},
onScheme:function(f){themed.push(f);return function(){themed=themed.filter(function(g){return g!==f;});};},
format:{number:function(v,d){return nf({maximumFractionDigits:d==null?2:d}).format(v);},
money:function(v,c){return nf({style:"currency",currency:c,trailingZeroDisplay:"stripIfInteger"}).format(v);},
percent:function(v,d){return nf({style:"percent",maximumFractionDigits:d==null?1:d}).format(v/100);},
compact:function(v){return nf({notation:"compact",maximumFractionDigits:1}).format(v);},
date:function(v){return new Intl.DateTimeFormat(window.novogent.locale,{dateStyle:"medium",timeZone:DAY.test(v)?"UTC":window.novogent.timeZone}).format(new Date(v));}}};
window.hermes={maxLength:${APP_PROMPT_MAX},send:function(p){return window.novogent.send(p).then(function(){return {ok:true};},function(e){
return {ok:false,error:e.code==="TOO_MANY_REQUESTS"?"throttled":e.code==="BAD_REQUEST"?"invalid":"undelivered"};});}};
D.addEventListener("click",function(e){var el=e.target&&e.target.closest?e.target.closest("[data-hermes-send]"):null;
if(el){e.preventDefault();window.hermes.send(el.getAttribute("data-hermes-send"));}});
if(parent!==window){
var channel=new MessageChannel();port=channel.port1;port.onmessage=receive;
parent.postMessage({type:"novogent:ready"},"*",[channel.port2]);
}
})();`;
