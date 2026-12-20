import type { TemplateText } from "@novogent/api/schemas/templates";
import { ChevronDown } from "lucide-react";

/** Text files a person opens one by one to read, each whole: the parts a template brings in. */
export function TextFiles({ files }: { files: readonly TemplateText[] }) {
  return (
    <ul>
      {files.map(({ path, content }) => (
        <li key={path} data-text-file={path}>
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-footnote font-medium text-accent">
              <span className="min-w-0 font-mono break-words">{path}</span>
              <ChevronDown
                aria-hidden
                className="size-3.5 shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <p
              tabIndex={0}
              className="mb-2 max-h-64 overflow-y-auto rounded-lg bg-fill-2 px-3 py-2 font-mono text-caption whitespace-pre-wrap break-words select-text"
            >
              {content}
            </p>
          </details>
        </li>
      ))}
    </ul>
  );
}
