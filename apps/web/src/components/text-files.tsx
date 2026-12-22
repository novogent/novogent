import { writtenOut } from "@novogent/api/schemas/written-out";
import { useTranslation } from "@novogent/i18n";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

/** A file somebody else wrote; `content` is null for one nobody could read as text. */
export interface TextFile {
  path: string;
  content: string | null;
}

/** Text files a person opens one by one to read, each whole: the parts a Bot from elsewhere brings. */
export function TextFiles({ files }: { files: readonly TextFile[] }) {
  const { t } = useTranslation();
  return (
    <ul>
      {files.map(({ path, content }) => (
        <li key={path} data-text-file={path}>
          {content === null ? (
            <p className="flex min-h-11 flex-col justify-center text-footnote text-ink-2">
              <span dir="ltr" className="text-start font-mono break-words">
                {writtenOut(path)}
              </span>
              <span>{t("botEditor.arrival.unreadable")}</span>
            </p>
          ) : (
            <Opening path={path} content={content} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Its text is drawn once it opens: a Bot may bring megabytes of it. */
function Opening({ path, content }: { path: string; content: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="group" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-footnote font-medium text-accent">
        <span dir="ltr" className="min-w-0 font-mono break-words">
          {writtenOut(path)}
        </span>
        <ChevronDown
          aria-hidden
          className="size-3.5 shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      {open ? (
        <p
          tabIndex={0}
          className="mb-2 max-h-64 overflow-y-auto rounded-lg bg-fill-2 px-3 py-2 font-mono text-caption whitespace-pre-wrap break-words select-text"
        >
          {writtenOut(content)}
        </p>
      ) : null}
    </details>
  );
}
