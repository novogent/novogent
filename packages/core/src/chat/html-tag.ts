/**
 * `html`, the template tag both page frames give a page a Bot wrote: it escapes every value but
 * another template's markup. It is script text, defined inside the frame's own function.
 */
export const HTML_TAG = `function Html(t){this.text=t;}Html.prototype.toString=function(){return this.text;};
function part(v){return v==null||v===false?"":Array.isArray(v)?v.map(part).join(""):v instanceof Html?v.text:String(v).replace(/[&<>"']/g,function(c){return "&#"+c.charCodeAt(0)+";";});}
function html(s){var o=s[0];for(var i=1;i<s.length;i++)o+=part(arguments[i])+s[i];return new Html(o);}`;
