import {
  highlightCode,
  parseMarkdown,
  plainText,
  tableCsv,
  tableMarkdown,
  type Block,
  type CalloutKind,
  type CodeToken,
  type CodeTokenKind,
  type Inline,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import {
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  Info,
  Lightbulb,
  OctagonAlert,
  TriangleAlert,
} from "lucide-react";
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Notice } from "@/components/states";

import { DiagramView } from "./diagram";
import { MathView } from "./math";
import { MentionText, WithoutMentions } from "./mention";
import { PageCard, PageLink } from "./page-card";
import { PreviewBlock } from "./preview-card";
import { useCopy } from "./use-copy";
import { ViewBlock, ViewMomentProvider } from "./view-card";
import { WidgetGrid } from "./widgets";

/** The reply's own prefix for its footnotes' ids, so two replies' notes never share one. */
const NoteScope = createContext("");

/**
 * A Bot's Markdown, drawn from Novogent's own tree: nothing in it becomes markup. `at` is when it
 * was written, so its views draw as they stood then; without it they draw as they stand now.
 */
export const Markdown = memo(function Markdown({
  text,
  at = null,
}: {
  text: string;
  at?: number | null;
}) {
  const tree = useMemo(() => parseMarkdown(text), [text]);
  const scope = useId();
  return (
    <NoteScope.Provider value={scope}>
      <ViewMomentProvider value={at}>
        <div className="flex flex-col gap-3 text-body leading-[1.6] select-text">
          {tree.map(renderBlock)}
        </div>
      </ViewMomentProvider>
    </NoteScope.Provider>
  );
});

function renderInline(node: Inline, key: number): ReactNode {
  switch (node.t) {
    case "text":
      return node.v.includes("@") ? <MentionText key={key} text={node.v} /> : node.v;
    case "strong":
      return (
        <strong key={key} className="font-semibold">
          {node.c.map(renderInline)}
        </strong>
      );
    case "em":
      return <em key={key}>{node.c.map(renderInline)}</em>;
    case "del":
      return <del key={key}>{node.c.map(renderInline)}</del>;
    case "code":
      return (
        <code key={key} className="rounded-sm bg-fill-2 px-1 py-px font-mono text-[0.875em]">
          {node.v}
        </code>
      );
    case "br":
      return <br key={key} />;
    case "math":
      return <MathView key={key} tex={node.v} display={node.display} />;
    case "note":
      return <NoteRef key={key} n={node.n} />;
    case "link":
      return node.page ? (
        <PageLink key={key} page={node.page}>
          <WithoutMentions>{node.c.map(renderInline)}</WithoutMentions>
        </PageLink>
      ) : node.href ? (
        <a
          key={key}
          href={node.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-accent underline decoration-[color-mix(in_oklab,var(--ng-accent)_35%,transparent)] underline-offset-3 hover:decoration-accent"
        >
          <WithoutMentions>{node.c.map(renderInline)}</WithoutMentions>
        </a>
      ) : (
        <span key={key}>{node.c.map(renderInline)}</span>
      );
  }
}

function renderBlock(block: Block, key: number): ReactNode {
  switch (block.t) {
    case "p":
      return (
        <p key={key} className="break-words [unicode-bidi:plaintext]">
          {block.c.map(renderInline)}
        </p>
      );
    case "h": {
      const size = block.level <= 2 ? "text-title" : "text-body font-semibold";
      return (
        <p
          key={key}
          role="heading"
          aria-level={Math.min(block.level + 1, 6)}
          className={`${size} break-words [unicode-bidi:plaintext]`}
        >
          {block.c.map(renderInline)}
        </p>
      );
    }
    case "code":
      return <CodeBlock key={key} lang={block.lang} code={block.v} />;
    case "quote":
      return (
        <blockquote
          key={key}
          dir="auto"
          className="flex flex-col gap-3 border-s-2 border-line-strong ps-3 text-ink-2"
        >
          {block.c.map(renderBlock)}
        </blockquote>
      );
    case "list": {
      const items = block.items.map((item, index) => (
        <li
          key={index}
          // A task's box stands for its bullet; a numbered task keeps its number.
          className={`ps-1 marker:text-ink-3 marker:tabular-nums ${!block.ordered && item.checked !== null ? "list-none" : ""}`}
        >
          {/* A task's box and its text share a row, the box centred on the text's first line. */}
          <div className="inline-flex w-full gap-2 align-top">
            {item.checked !== null ? <TaskBox done={item.checked} /> : null}
            <div className="flex min-w-0 flex-1 flex-col gap-2">{item.c.map(renderBlock)}</div>
          </div>
        </li>
      ));
      return block.ordered ? (
        <ol
          key={key}
          dir="auto"
          start={block.start}
          className="flex list-decimal flex-col gap-1 ps-6"
        >
          {items}
        </ol>
      ) : (
        <ul key={key} dir="auto" className="flex list-disc flex-col gap-1 ps-6">
          {items}
        </ul>
      );
    }
    case "table":
      return <TableBlock key={key} table={block} />;
    case "hr":
      return <hr key={key} className="my-3 border-0 hairline-t" />;
    case "math":
      return <MathView key={key} tex={block.v} display />;
    case "diagram":
      return <DiagramView key={key} source={block.v} />;
    case "preview":
      return <PreviewBlock key={key} file={block.file} height={block.height} />;
    case "widgets":
      return <WidgetGrid key={key} items={block.items} />;
    case "view":
      return <ViewBlock key={key} view={block} />;
    case "page":
      return (
        <PageCard key={key} page={block.page} label={plainText([block])}>
          {block.c.map(renderInline)}
        </PageCard>
      );
    case "callout":
      return (
        <Callout key={key} kind={block.kind}>
          {block.c.map(renderBlock)}
        </Callout>
      );
    case "details":
      return (
        <details
          key={key}
          open={block.open}
          className="group rounded-xl bg-fill-1 [&[open]>summary]:hairline-b"
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3.5 py-2 font-medium select-none [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden
              className="size-4 flex-none text-ink-2 transition-transform duration-200 group-open:rotate-90 rtl:group-open:-rotate-90 motion-reduce:transition-none"
            />
            <span className="min-w-0 break-words">{block.summary.map(renderInline)}</span>
          </summary>
          <div className="flex flex-col gap-3 px-3.5 pt-2.5 pb-3">{block.c.map(renderBlock)}</div>
        </details>
      );
    case "notes":
      return <NotesBlock key={key} items={block.items} />;
  }
}

const CALLOUT: Record<
  CalloutKind,
  { tone: "info" | "warning" | "danger"; icon: typeof Info; colour: string }
> = {
  note: { tone: "info", icon: Info, colour: "text-info" },
  tip: { tone: "info", icon: Lightbulb, colour: "text-success" },
  important: { tone: "info", icon: CircleAlert, colour: "text-accent" },
  warning: { tone: "warning", icon: TriangleAlert, colour: "text-warning" },
  caution: { tone: "danger", icon: OctagonAlert, colour: "text-danger" },
};

/**
 * A GitHub alert as a notice: its kind named first, its words after. It is a note, not an alert,
 * so a reply read again never announces it.
 */
function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const { t } = useTranslation();
  const { tone, icon: Icon, colour } = CALLOUT[kind];
  return (
    <Notice
      tone={tone}
      role="note"
      data-callout={kind}
      icon={<Icon className={colour} strokeWidth={2} />}
      className="text-body"
    >
      <div className="flex flex-col gap-2">
        <p className="font-semibold">{t(`chat.callout.${kind}`)}</p>
        {children}
      </div>
    </Notice>
  );
}

const noteId = (scope: string, n: number) => `${scope}-note-${n}`;

/** Moves to the footnote in place: the chat scrolls on its own, so the address never changes. */
function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
  event.preventDefault();
  const target = document.getElementById(id);
  if (!target) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  target.focus({ preventScroll: true });
}

/** A citation of a footnote: its number, raised, moving to the note at the reply's end. */
function NoteRef({ n }: { n: number }) {
  const { t } = useTranslation();
  const id = noteId(useContext(NoteScope), n);
  return (
    <sup className="ms-px">
      <a
        href={`#${id}`}
        onClick={(event) => jump(event, id)}
        aria-label={t("chat.notes.cite", { n })}
        data-note-ref={n}
        className="rounded-sm px-0.5 text-caption font-medium text-accent tabular-nums hover:underline"
      >
        {n}
      </a>
    </sup>
  );
}

/** The footnotes a reply cites, under a hairline at its end. */
function NotesBlock({ items }: { items: Extract<Block, { t: "notes" }>["items"] }) {
  const { t } = useTranslation();
  const scope = useContext(NoteScope);
  return (
    <section aria-label={t("chat.notes.label")} className="hairline-t pt-3">
      <ol className="flex list-decimal flex-col gap-1 ps-6 text-footnote text-ink-2 marker:tabular-nums">
        {items.map((item) => (
          <li
            key={item.n}
            id={noteId(scope, item.n)}
            tabIndex={-1}
            className="rounded-sm ps-1 break-words outline-offset-2"
          >
            {item.c.map(renderInline)}
          </li>
        ))}
      </ol>
    </section>
  );
}

const KIND_CLASS: Record<CodeTokenKind, string> = {
  plain: "",
  keyword: "text-code-keyword",
  string: "text-code-string",
  number: "text-code-number",
  name: "text-code-name",
  type: "text-code-type",
  comment: "text-ink-2 italic",
  added: "text-success",
  removed: "text-danger",
};

/** A task's box in a reply, centred on its first line: done or not, named so for a screen reader. */
function TaskBox({ done }: { done: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex h-[1lh] flex-none items-center">
      <input
        type="checkbox"
        checked={done}
        readOnly
        disabled
        aria-label={t(done ? "chat.task.done" : "chat.task.open")}
        className="accent-[var(--ng-accent)]"
      />
    </span>
  );
}

/**
 * The block's coloured runs once the highlighter has them. While a reply streams, the runs of the
 * code seen so far stay coloured and the newer tail shows plain until the next pass.
 */
function useHighlighted(lang: string, code: string): ReactNode {
  const [done, setDone] = useState<{ code: string; tokens: CodeToken[] } | null>(null);
  useEffect(() => {
    let live = true;
    void highlightCode(lang, code).then(
      (tokens) => live && setDone(tokens ? { code, tokens } : null),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [lang, code]);
  if (!done || !code.startsWith(done.code)) return code;
  return (
    <>
      {done.tokens.map((token, index) =>
        token.kind === "plain" ? (
          token.text
        ) : (
          <span key={index} className={KIND_CLASS[token.kind]}>
            {token.text}
          </span>
        ),
      )}
      {code.slice(done.code.length)}
    </>
  );
}

/** A table, with ways to copy it as Markdown or as CSV for a spreadsheet. */
function TableBlock({ table }: { table: Extract<Block, { t: "table" }> }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <div
        tabIndex={0}
        className="max-w-full overflow-x-auto rounded-xl ring-[0.5px] ring-line-strong"
      >
        <table dir="auto" className="w-full border-collapse text-subhead tabular-nums">
          <thead className="bg-fill-1">
            <tr>
              {table.head.map((cell, index) => (
                <th
                  key={index}
                  style={{ textAlign: table.align[index] ?? "left" }}
                  className="px-3.5 py-2 text-footnote font-semibold text-ink-2"
                >
                  {cell.map(renderInline)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="hairline-t">
                {row.map((cell, index) => (
                  <td
                    key={index}
                    style={{ textAlign: table.align[index] ?? "left" }}
                    className="px-3.5 py-2 align-top"
                  >
                    {cell.map(renderInline)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end gap-1">
        <CopyButton
          text={() => tableMarkdown(table)}
          label={t("chat.table.copyMarkdown")}
          kind="markdown"
        />
        <CopyButton text={() => tableCsv(table)} label={t("chat.table.copyCsv")} kind="csv" />
      </div>
    </div>
  );
}

function CopyButton({ text, label, kind }: { text: () => string; label: string; kind: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <Button
      variant="quiet"
      size="sm"
      data-copy-table={kind}
      onClick={() => void copy(text())}
      icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
    >
      <span aria-live="polite">{copied ? t("chat.code.copied") : label}</span>
    </Button>
  );
}

/** Code with its language named, coloured where the language is known, and a copy button. */
export function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const shown = useHighlighted(lang, code);
  return (
    <div className="overflow-hidden rounded-xl bg-sunken ring-[0.5px] ring-line-strong">
      <div className="flex h-9 items-center justify-between pe-1 ps-4">
        <span className="font-mono text-caption text-ink-2">{lang}</span>
        <Button
          variant="quiet"
          size="sm"
          onClick={() => void copy(code)}
          aria-label={copied ? t("chat.code.copied") : t("chat.code.copy")}
          title={t("chat.code.copy")}
          icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        >
          {copied ? t("chat.code.copied") : t("chat.actions.copy")}
        </Button>
      </div>
      <pre
        tabIndex={0}
        className="overflow-x-auto px-4 pt-0.5 pb-3.5 font-mono text-footnote leading-[1.65] whitespace-pre-wrap"
      >
        <code>{shown}</code>
      </pre>
    </div>
  );
}
