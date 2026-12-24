import { frameHead } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { loadFileReader, type ReadFile } from "@novogent/ui-native/file-readers";
import { useQuery } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { EncodingType, readAsStringAsync } from "expo-file-system/legacy";
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { z } from "zod";

import {
  IsolatedFrame,
  type IsolatedFrameHandle,
  OFFLINE,
  useFrameTheme,
} from "@/components/chat/live-frame";

/** The most of a file one message to the frame carries. */
const PART = 1024 * 1024;

const messageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("more"), at: z.number().int().nonnegative() }),
  z.object({ type: z.literal("shown") }),
  z.object({ type: z.literal("rows"), count: z.number().int().nonnegative() }),
  z.object({ type: z.literal("broken") }),
]);

function readMessage(data: string): z.infer<typeof messageSchema> | null {
  try {
    return messageSchema.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
}

const CSS =
  "html,body{height:100%}#pages{padding:8px}" +
  ".page{position:relative;margin:0 0 8px;background:var(--muted);overflow:hidden}.page canvas{width:100%;display:block}" +
  "#book{height:100%;display:flex;flex-direction:column}" +
  "#sheets{flex:none;display:flex;gap:6px;overflow-x:auto;padding:8px}" +
  "#sheets button{flex:none;min-height:44px;padding:0 14px;border:0;border-radius:22px;font:inherit;font-size:13px;background:var(--muted);color:inherit}" +
  "#sheets button[aria-pressed=true]{background:var(--foreground);color:var(--background)}" +
  "#table{flex:1;overflow:auto;font-size:13px}" +
  ".row{display:flex;box-sizing:border-box;border-bottom:1px solid var(--border)}" +
  ".row span{flex:none;width:160px;box-sizing:border-box;padding:7px 10px;line-height:1.35;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
  ".head{position:sticky;top:0;z-index:1;font-weight:600;background:var(--background)}" +
  "#rows{position:relative}#rows .row{position:absolute;inset-inline-start:0}" +
  "iframe{border:0;width:100%;height:100%;display:block}";

// The page's own script. The file comes in parts, each asked for once the last one is held, so
// neither side holds more than one on its way. What a file says is only ever set as text, drawn on
// a canvas, or put in a frame that runs no script.
const SCRIPT = String.raw`
const say=(message)=>window.ReactNativeWebView.postMessage(JSON.stringify(message));
const unpack=async(code)=>new Response(new Blob([Uint8Array.from(atob(code),(byte)=>byte.charCodeAt(0))])
  .stream().pipeThrough(new DecompressionStream("gzip"))).text();
const run=(code)=>{const script=document.createElement("script");script.textContent=code;document.head.append(script)};
const add=(parent,name,set)=>{const made=Object.assign(document.createElement(name),set);parent.append(made);return made};
const receive=()=>new Promise((done)=>{
  const bytes=new Uint8Array(given.size);let held=0;
  const take=(event)=>{
    if(typeof event.data!=="string"||!event.data.startsWith("{"))return;
    const part=JSON.parse(event.data);
    if(part.at!==held)return;
    const text=atob(part.data);
    for(let i=0;i<text.length;i+=1)bytes[held+i]=text.charCodeAt(i);
    held+=text.length;
    if(held<given.size&&text.length)return say({type:"more",at:held});
    // The readers send this page messages of their own.
    for(const place of [window,document])place.removeEventListener("message",take);
    done(bytes);
  };
  for(const place of [window,document])place.addEventListener("message",take);
  say({type:"more",at:0});
});
const show={
  async pdf(bytes){
    const {getDocument,GlobalWorkerOptions}=NgFile;
    const worker=await unpack(given.worker);
    // Without a worker the reader runs beside the page: slower, and still outside the app.
    try{GlobalWorkerOptions.workerPort=new Worker(URL.createObjectURL(new Blob([worker],{type:"text/javascript"})))}
    catch{run(worker)}
    const pdf=await getDocument({data:bytes}).promise;
    const size=(await pdf.getPage(1)).getViewport({scale:1});
    const list=add(document.body,"div",{id:"pages"});
    const state=new Map();
    const draw=async(box,number)=>{
      const mine={};state.set(box,mine);
      const page=await pdf.getPage(number);
      if(state.get(box)!==mine)return;
      const flat=page.getViewport({scale:1});
      box.style.aspectRatio=flat.width+"/"+flat.height;
      const viewport=page.getViewport({scale:box.clientWidth/flat.width*Math.min(devicePixelRatio||1,3)});
      const canvas=document.createElement("canvas");
      canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
      mine.task=page.render({canvas,viewport});
      await mine.task.promise;
      if(state.get(box)===mine)box.replaceChildren(canvas);
    };
    // Only the pages near the screen hold a picture; a long file would fill the phone's memory.
    const seen=new IntersectionObserver((entries)=>{
      for(const {target,isIntersecting} of entries){
        if(isIntersecting){if(!state.has(target))draw(target,Number(target.dataset.page)).catch(()=>undefined)}
        else{state.get(target)?.task?.cancel();state.delete(target);target.replaceChildren()}
      }
    },{rootMargin:"100% 0px"});
    for(let number=1;number<=pdf.numPages;number+=1){
      const box=add(list,"div",{className:"page",role:"img",
        ariaLabel:given.page.replace("{page}",number).replace("{pages}",pdf.numPages)});
      box.dataset.page=number;box.style.aspectRatio=size.width+"/"+size.height;
      seen.observe(box);
    }
  },
  async xlsx(bytes){
    const text=NgFile.cellText(given.language,given.words);
    const sheets=(await NgFile.readWorkbook(bytes.buffer)).map(({sheet,data})=>({name:sheet,data}));
    const book=add(document.body,"div",{id:"book"});
    const tabs=sheets.length>1?add(book,"div",{id:"sheets",role:"group",ariaLabel:given.sheets}):null;
    const table=add(book,"div",{id:"table",role:"table",tabIndex:0});
    let redraw=()=>undefined;
    const open=(index)=>{
      const {name,data:[head=[],...body]}=sheets[index]??{name:"",data:[]};
      let columns=Math.max(head.length,1);
      for(const row of body.slice(0,50))columns=Math.max(columns,row.length);
      const width=columns*160+"px";
      const line=(parent,cells,at,role)=>{
        const row=add(parent,"div",{className:"row",role:"row",ariaRowIndex:at});row.style.width=width;
        for(let i=0;i<columns;i+=1)add(row,"span",{role,textContent:text(cells[i]??null)||"\u00a0"});
        return row;
      };
      table.replaceChildren();table.scrollTo(0,0);
      table.ariaLabel=given.name+": "+name;table.ariaRowCount=body.length+1;
      const top=line(table,head,1,"columnheader");top.classList.add("head");
      const height=top.offsetHeight;
      const rows=add(table,"div",{id:"rows",role:"rowgroup"});
      rows.style.width=width;rows.style.height=body.length*height+"px";
      let from=-1;
      redraw=()=>{
        const first=Math.max(0,Math.floor(table.scrollTop/height)-12);
        if(first===from)return;from=first;
        rows.replaceChildren();
        const last=Math.min(body.length,first+Math.ceil(table.clientHeight/height)+24);
        for(let i=first;i<last;i+=1)line(rows,body[i],i+2,"cell").style.top=i*height+"px";
      };
      redraw();
      tabs?.childNodes.forEach((tab,at)=>{tab.ariaPressed=String(at===index)});
      say({type:"rows",count:body.length});
    };
    let waiting=false;
    table.addEventListener("scroll",()=>{
      if(waiting)return;waiting=true;
      requestAnimationFrame(()=>{waiting=false;redraw()});
    });
    sheets.forEach(({name},index)=>{if(tabs)add(tabs,"button",{type:"button",textContent:name,onclick:()=>open(index)})});
    open(0);
  },
  async docx(bytes){
    const {value}=await NgFile.word.convertToHtml({arrayBuffer:bytes.buffer});
    const frame=document.createElement("iframe");
    frame.title=given.name;
    frame.setAttribute("sandbox","allow-popups allow-popups-to-escape-sandbox");
    frame.srcdoc=NgFile.wordPage(value,given.theme);
    document.body.append(frame);
  },
};
(async()=>{
  try{
    run(await unpack(given.code));
    await show[given.kind](await receive());
    say({type:"shown"});
  }catch{say({type:"broken"})}
})();`;

/** JSON a script can hold: nothing in it can close the script. */
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * A PDF, an Excel or a Word file read by the web app's own readers inside a closed frame, for a
 * phone whose system reads none of them inside an app. The frame gets the file's bytes and the
 * theme; it has no network and nothing of the session.
 */
export function ReaderFrame({
  uri,
  kind,
  name,
  onBroken,
}: {
  /** The file on this phone. */
  uri: string;
  kind: ReadFile;
  name: string;
  onBroken: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useFrameTheme();
  const frame = useRef<IsolatedFrameHandle>(null);
  const [shown, setShown] = useState(false);
  const [rows, setRows] = useState<number | null>(null);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const reader = useQuery({
    queryKey: ["file-reader", kind],
    queryFn: () => loadFileReader(kind),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const html = useMemo(() => {
    if (!reader.data) return null;
    const given = {
      ...reader.data,
      kind,
      name,
      theme,
      language,
      size: new File(uri).size,
      page: t("files.view.page", { page: "{page}", pages: "{pages}" }),
      sheets: t("files.view.sheets"),
      words: { yes: t("files.view.cellTrue"), no: t("files.view.cellFalse") },
    };
    // Two fingers bring a page of a PDF closer.
    const closer =
      kind === "pdf"
        ? `<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=6,user-scalable=yes">`
        : "";
    return (
      `${OFFLINE}${frameHead(theme, CSS)}${closer}<body><script>` +
      `const given=${inScript(given)};${SCRIPT}</script>`
    );
  }, [reader.data, kind, name, theme, language, uri, t]);

  const onMessage = (data: string) => {
    const message = readMessage(data);
    if (message?.type === "more")
      readAsStringAsync(uri, {
        encoding: EncodingType.Base64,
        position: message.at,
        length: PART,
      }).then((part) => frame.current?.post({ at: message.at, data: part }), onBroken);
    else if (message?.type === "shown") setShown(true);
    else if (message?.type === "rows") setRows(message.count);
    else if (message?.type === "broken") onBroken();
  };
  return (
    <View className="flex-1 bg-elevated">
      {html ? (
        <IsolatedFrame
          ref={frame}
          testID="document"
          title={name}
          html={html}
          onMessage={onMessage}
          onError={onBroken}
          style={{ flex: 1 }}
        />
      ) : null}
      {rows !== null ? (
        <Text size="footnote" tone="ink-2" className="px-3 py-2">
          {t("files.view.rows", { count: rows })}
        </Text>
      ) : null}
      {shown ? null : (
        <View className="absolute inset-0 bg-elevated p-3">
          <ListSkeleton rows={6} />
        </View>
      )}
    </View>
  );
}
