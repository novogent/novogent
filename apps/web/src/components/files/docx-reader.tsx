import { framed, frameHead } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import mammoth from "mammoth";
import { useEffect, useRef, useState } from "react";

import { ListSkeleton } from "@/components/states";
import { useFrameTheme } from "@/lib/page-frame";

// The document's own markup, read from the file and drawn in a frame whose content policy runs no
// script and loads nothing but its own pictures; a link opens in a new tab. The sandbox still
// allows scripts: a frame without them cannot be checked by an accessibility scan, which waits on it.
const DOCUMENT_CSS =
  "body{padding:20px 24px;font-size:15px;line-height:1.55;overflow-wrap:anywhere}" +
  "h1,h2,h3,h4{line-height:1.25}img{max-width:100%;height:auto}a{color:var(--accent)}" +
  "table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid var(--border);padding:6px 10px;vertical-align:top}";
const LOCKED =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">` +
  `<base target="_blank">`;

/** A Word document (.docx) as its text, headings, lists, tables and pictures, in the app's theme. */
export default function DocxReader({
  bytes,
  name,
  onError,
}: {
  bytes: ArrayBuffer;
  name: string;
  onError: () => void;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const theme = useFrameTheme(box);
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    mammoth.convertToHtml({ arrayBuffer: bytes.slice(0) }).then(
      (result) => live && setHtml(result.value),
      () => live && onError(),
    );
    return () => {
      live = false;
    };
  }, [bytes, onError]);

  return (
    <div ref={box}>
      {html !== null && theme ? (
        <iframe
          data-docx
          title={name}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          srcDoc={framed(html, LOCKED + frameHead(theme, DOCUMENT_CSS))}
          className="h-[min(75dvh,900px)] w-full rounded-xl border-0 bg-fill-1 ring-[0.5px] ring-line"
        />
      ) : (
        <ListSkeleton label={t("common.loading")} rows={6} />
      )}
    </div>
  );
}
