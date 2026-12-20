/**
 * The frame's look at its own page, as the source of a function that takes what to do with the
 * findings (`pageFindingsSchema`, without its scheme). It runs once, when the page has loaded and
 * settled, answers also when it found nothing, and in figures only: the page's script shares the
 * frame and could write words meant for the Bot. Text over a picture or a gradient is not judged,
 * since its ground has no one colour.
 */
export const CHECK_SCRIPT = `function(done){
var D=document,R=D.documentElement,SETTLED=1500,TIGHT=8,MOST=800;
addEventListener("load",function(){setTimeout(function(){try{look();}catch(x){}},SETTLED);});
function look(){var b=D.body,W=innerWidth,out=[];if(!b||W<2)return;
var by=Math.round(Math.max(R.scrollWidth,b.scrollWidth)-W);
if(by>2)out.push({kind:"overflow",by:Math.min(by,20000)});
var c=D.createElement("canvas");c.width=c.height=1;
var x=c.getContext("2d",{willReadFrequently:true}),known={};
function rgba(s){if(known[s])return known[s];x.clearRect(0,0,1,1);x.fillStyle="#000";x.fillStyle=s;x.fillRect(0,0,1,1);
var p=x.getImageData(0,0,1,1).data;return known[s]=[p[0],p[1],p[2],p[3]/255];}
function over(t,u){var a=t[3]+u[3]*(1-t[3]);if(!a)return [0,0,0,0];
return [0,1,2].map(function(i){return (t[i]*t[3]+u[i]*u[3]*(1-t[3]))/a;}).concat(a);}
function light(v){var l=[0,1,2].map(function(i){var n=v[i]/255;return n<=0.04045?n/12.92:Math.pow((n+0.055)/1.055,2.4);});
return 0.2126*l[0]+0.7152*l[1]+0.0722*l[2];}
function ratio(p,q){var m=light(p),n=light(q);return (Math.max(m,n)+0.05)/(Math.min(m,n)+0.05);}
function hex(v){return "#"+[0,1,2].map(function(i){return ("0"+Math.round(v[i]).toString(16)).slice(-2);}).join("");}
function ground(el,left,top){var stack=D.elementsFromPoint(left,top),i=stack.indexOf(el),g=[0,0,0,0];if(i<0)return null;
for(;i<stack.length;i++){var e=stack[i],s=getComputedStyle(e);
if(/^(img|video|canvas|iframe|svg)$/i.test(e.tagName)||e.ownerSVGElement||s.backgroundImage!=="none")return null;
g=over(g,rgba(s.backgroundColor));if(g[3]>0.99)return g;}return null;}
var open=!!D.querySelector('body[data-surface="canvas"],body>[data-surface="canvas"]');
function holder(el){for(var a=el;a&&a!==b&&a!==R;a=a.parentElement){var s=getComputedStyle(a);
if(s.backgroundImage==="none"&&rgba(s.backgroundColor)[3]<0.02)continue;
var r=a.getBoundingClientRect();if(r.width>=120&&r.height>=56)return r;}return open?null:{left:0,right:W};}
var walk=D.createTreeWalker(b,NodeFilter.SHOW_TEXT),node,seen=0,tight=0,gap=TIGHT,poor=0,worst=null;
while((node=walk.nextNode())&&seen<MOST){if(!node.nodeValue.trim())continue;var el=node.parentElement;
if(!el||/^(script|style|noscript|template|option)$/i.test(el.tagName)||el.closest('[aria-hidden="true"],svg')||el.offsetWidth<2)continue;
var s=getComputedStyle(el);if(s.visibility!=="visible")continue;
var range=D.createRange();range.selectNodeContents(node);var q=range.getBoundingClientRect();
if(q.width<2||q.height<2||q.right<0||q.left>W)continue;seen++;
var box=holder(el);if(box){var near=Math.min(q.left-box.left,box.right-q.right);
if(near<TIGHT&&near>-2){tight++;gap=Math.min(gap,Math.max(0,near));}}
var ink=rgba(s.webkitTextFillColor||s.color),alpha=ink[3];
for(var a=el;a&&a!==b;a=a.parentElement){var z=getComputedStyle(a);alpha*=Number(z.opacity);if(rgba(z.backgroundColor)[3]>0)break;}
if(alpha<0.05)continue;
var line=range.getClientRects()[0],base=ground(el,line.left+line.width/2,line.top+line.height/2);if(!base)continue;
var shown=over([ink[0],ink[1],ink[2],alpha],base),k=ratio(shown,base),f=parseFloat(s.fontSize);
var need=f>=24||(f>=18.66&&Number(s.fontWeight)>=700)?3:4.5;
if(k<need-0.05){poor++;if(!worst||k<worst.ratio)worst={ratio:Math.max(1,k),ink:hex(shown),ground:hex(base)};}}
if(tight)out.push({kind:"edge",gap:Math.round(gap),count:tight});
if(worst)out.push({kind:"contrast",ratio:worst.ratio,ink:worst.ink,ground:worst.ground,count:poor});
var lost=[].filter.call(D.querySelectorAll("[data-icon]"),function(i){return !getComputedStyle(i).getPropertyValue("--icon").trim();}).length;
if(lost)out.push({kind:"icon",count:Math.min(lost,1000)});
done({width:Math.round(W),problems:out});}}`;
