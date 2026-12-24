import { wordPage } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import mammoth from "mammoth";
import { useEffect, useRef, useState } from "react";

import { ListSkeleton } from "@/components/states";
import { useFrameTheme } from "@/lib/page-frame";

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

  // The sandbox still allows scripts, though the page's policy runs none: a frame without them
  // cannot be checked by an accessibility scan, which waits on it.
  return (
    <div ref={box}>
      {html !== null && theme ? (
        <iframe
          data-docx
          title={name}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          srcDoc={wordPage(html, theme)}
          className="h-[min(75dvh,900px)] w-full rounded-xl border-0 bg-fill-1 ring-[0.5px] ring-line"
        />
      ) : (
        <ListSkeleton label={t("common.loading")} rows={6} />
      )}
    </div>
  );
}
