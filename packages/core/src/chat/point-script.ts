/**
 * The half of pointing (./point.ts) that runs inside a page's frame, the same in a Bot's page and in
 * a company app. It defines `pointer(say)`, which takes the host's commands and answers through
 * `say`. The script stands first in the page and listens on the window before the page can, so while
 * a person points, the page gets no press or key of theirs. Scrolling stays, and with it a finger's
 * drag. Pressing chooses a part; the arrow keys move from part to part and Escape ends it.
 */
export const POINT_SCRIPT = String.raw`function pointer(say){
var D=document,R=D.documentElement,on=false,part=null,inner=[],box=null,off=null,hide=0;
var ROLES=[["h1,h2,h3,h4,h5,h6,[role=heading]","heading"],["button,[role=button],input[type=button],input[type=submit],input[type=reset]","button"],
["a[href],[role=link]","link"],["img,picture,[role=img]","picture"],["svg,canvas","drawing"],["input,select,textarea,label","field"],
["ul,ol,dl","list"],["li,dt,dd","list item"],["table","table"],["tr","table row"],["td,th","table cell"],["form","form"],["video,audio","player"],
["nav,menu","menu"],["header","header"],["footer","footer"],["p,span,strong,em,b,i,small,blockquote,pre,code,time","text"]];
function role(e){for(var i=0;i<ROLES.length;i++)if(e.matches(ROLES[i][0]))return ROLES[i][1];return "box";}
function words(e){var t=e.innerText||(e.namespaceURI!==R.namespaceURI&&e.textContent)||e.getAttribute("aria-label")||e.getAttribute("alt")||e.getAttribute("title")||e.getAttribute("placeholder")||"";
return t.replace(/\s+/g," ").trim().slice(0,200).replace(/[\uD800-\uDBFF]$/,"");}
function path(e){var steps=[];for(var n=e;n&&n!==R;n=n.parentElement){
if(n===D.body){steps.unshift("body");break;}
if(n.id){var own="#"+CSS.escape(n.id);if(D.querySelectorAll(own).length===1){steps.unshift(own);break;}}
var same=n.parentElement?[].filter.call(n.parentElement.children,function(c){return c.localName===n.localName;}):[n];
steps.unshift(CSS.escape(n.localName)+(same.length>1?":nth-of-type("+(same.indexOf(n)+1)+")":""));}
while(steps.length>1&&steps.join(" > ").length>4096)steps.shift();return steps.join(" > ").slice(0,4096);}
function seen(e){if(e===box||e===off||!e.getBoundingClientRect)return false;var r=e.getBoundingClientRect();return r.width>1&&r.height>1;}
function same(a,b){var x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
return Math.abs(x.left-y.left)<1&&Math.abs(x.top-y.top)<1&&Math.abs(x.width-y.width)<1&&Math.abs(x.height-y.height)<1;}
function draw(e){if(!e||!e.isConnected){if(box)box.remove();box=null;return;}
if(!box){box=D.createElement("div");box.setAttribute("aria-hidden","true");R.appendChild(box);}
var r=e.getBoundingClientRect(),s=box.style;s.cssText="all:initial;position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;border-radius:6px;outline:2px solid var(--accent,Highlight);box-shadow:0 0 0 4px var(--card,Canvas);";
s.left=r.left+"px";s.top=r.top+"px";s.width=r.width+"px";s.height=r.height+"px";box._of=e;}
function again(){if(box)draw(box._of);}
function choose(e){part=e;draw(e);say({type:"novogent:pointed",part:{selector:path(e),role:role(e),words:words(e)}});}
function near(e){e.scrollIntoView({block:"nearest",inline:"nearest"});choose(e);}
function beside(back){var e=part;do{e=back?e.previousElementSibling:e.nextElementSibling;}while(e&&!seen(e));return e;}
function first(e){return [].filter.call(e.children,seen)[0];}
function move(to){if(part&&!part.isConnected){part=null;inner=[];}
if(!part){var f=D.body&&first(D.body);if(f)near(f);return;}
var e=null;
if(to==="larger"){for(e=part.parentElement;e&&e!==D.body&&e!==R&&same(e,part);)e=e.parentElement;if(!e||e===R)return;inner.push(part);}
else if(to==="smaller"){e=inner.pop();if(!e||!e.isConnected)for(e=first(part);e&&same(e,part)&&first(e);)e=first(e);}
else{e=beside(to==="previous");if(e)inner=[];}
if(e)near(e);}
function set(want){clearTimeout(hide);part=null;inner=[];draw(null);if(on===want)return;on=want;
if(on){off=D.createElement("style");off.textContent="*{cursor:crosshair!important}iframe,object,embed{pointer-events:none!important}";R.appendChild(off);}
else if(off){off.remove();off=null;}}
function end(){set(false);say({type:"novogent:pointing",on:false});}
function show(s,left){clearTimeout(hide);if(on)return;var e=null;try{e=D.querySelector(s);}catch(x){return;}
if(!e){if(left)hide=setTimeout(function(){show(s,left-1);},250);return;}
e.scrollIntoView({block:"center"});draw(e);hide=setTimeout(function(){draw(null);},2500);}
var KEYS={ArrowUp:"larger",ArrowDown:"smaller",ArrowLeft:"previous",ArrowRight:"next"};
function held(e){if(!on||!e.isTrusted)return;e.stopImmediatePropagation();
var t=e.type;if(t==="keydown"){if(e.key==="Escape"){e.preventDefault();end();return;}
if(KEYS[e.key]){e.preventDefault();move(KEYS[e.key]);return;}if(e.key==="Tab")return;}
if(/^(touch|pointer)/.test(t))return;e.preventDefault();
if(t==="click"&&e.target&&e.target.nodeType===1&&e.target!==R){inner=[];choose(e.target);}}
["click","dblclick","auxclick","contextmenu","mousedown","mouseup","pointerdown","pointerup","touchstart","touchend","keydown","keyup","keypress","beforeinput","paste","drop","dragstart","submit"].forEach(function(t){
addEventListener(t,held,{capture:true,passive:/^(touch|pointer)/.test(t)});});
addEventListener("pointermove",function(e){if(!on||part||e.pointerType==="touch"||!e.target||e.target.nodeType!==1||e.target===R)return;draw(e.target);},{capture:true,passive:true});
addEventListener("scroll",again,{capture:true,passive:true});addEventListener("resize",again,{passive:true});
return function(d){
if(d.do==="on"){set(true);say({type:"novogent:pointing",on:true});return;}
if(d.do==="off"){set(false);return;}
if(d.do==="show"){show(String(d.selector),12);return;}
if(on)move(d.do);};}`;
