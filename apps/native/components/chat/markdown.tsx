import {
  type Block,
  type CalloutKind,
  type CodeToken,
  type CodeTokenKind,
  highlightCode,
  type Inline,
  parseMarkdown,
  plainText,
  tableCsv,
  tableMarkdown,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon, type IconTone } from "@novogent/ui-native/components/icon";
import { Sheet } from "@novogent/ui-native/components/sheet";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  Info,
  Lightbulb,
  type LucideIcon,
  OctagonAlert,
  Square,
  SquareCheck,
  TriangleAlert,
} from "lucide-react-native";
import {
  createContext,
  memo,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  I18nManager,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

import { DiagramView } from "./diagram";
import { useGround } from "./ground";
import { MathView } from "./math";
import { MentionText, WithoutMentions } from "./mention";
import { PageCard, PageLink } from "./page-card";
import { PreviewBlock } from "./preview-card";
import { useCopy } from "./use-copy";
import { ViewBlock, ViewMomentProvider } from "./view-card";
import { WidgetGrid } from "./widgets";

/** The phone's own fixed-width letters; the app brings none. */
export const MONO = { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) };

type Notes = Extract<Block, { t: "notes" }>["items"];

/** Opens a footnote of the reply the words belong to. */
const OpenNote = createContext<(n: number) => void>(() => undefined);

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
  const { t } = useTranslation();
  const tree = useMemo(() => parseMarkdown(text), [text]);
  const [note, setNote] = useState<number | null>(null);
  const notes = tree.flatMap((block) => (block.t === "notes" ? block.items : []));
  const opened = notes.find((each) => each.n === note);
  return (
    <OpenNote.Provider value={setNote}>
      <ViewMomentProvider value={at}>
        <View className="gap-3">{tree.map(renderBlock)}</View>
        {notes.length > 0 ? (
          <Sheet
            open={opened !== undefined}
            onClose={() => setNote(null)}
            title={t("chat.notes.cite", { n: note ?? 1 })}
          >
            <View className="px-5 pb-2">
              {opened ? <Paragraph>{opened.c.map(renderInline)}</Paragraph> : null}
            </View>
          </Sheet>
        ) : null}
      </ViewMomentProvider>
    </OpenNote.Provider>
  );
});

function Paragraph({ children }: { children: ReactNode }) {
  const ground = useGround();
  return <Text className={`font-regular text-body ${ground.text}`}>{children}</Text>;
}

function Heading({ level, children }: { level: number; children: ReactNode }) {
  const ground = useGround();
  return (
    <Text
      accessibilityRole="header"
      className={`${level <= 2 ? "font-heading text-title" : "font-strong text-body"} ${ground.text}`}
    >
      {children}
    </Text>
  );
}

function renderInline(node: Inline, key: number): ReactNode {
  switch (node.t) {
    case "text":
      return node.v.includes("@") ? <MentionText key={key} text={node.v} /> : node.v;
    case "strong":
      return (
        <Text key={key} className="font-strong">
          {node.c.map(renderInline)}
        </Text>
      );
    case "em":
      return (
        <Text key={key} style={{ fontStyle: "italic" }}>
          {node.c.map(renderInline)}
        </Text>
      );
    case "del":
      return (
        <Text key={key} className="line-through">
          {node.c.map(renderInline)}
        </Text>
      );
    case "code":
      return <InlineCode key={key} code={node.v} />;
    case "br":
      return "\n";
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
        <WebLink key={key} href={node.href}>
          <WithoutMentions>{node.c.map(renderInline)}</WithoutMentions>
        </WebLink>
      ) : (
        <Text key={key}>{node.c.map(renderInline)}</Text>
      );
  }
}

function InlineCode({ code }: { code: string }) {
  return (
    <Text style={MONO} className={useGround().code}>
      {code}
    </Text>
  );
}

function WebLink({ href, children }: { href: string; children: ReactNode }) {
  const { workspace } = useSession();
  return (
    <Text
      accessibilityRole="link"
      onPress={() => void openLink(href, workspace.origin)}
      className={useGround().link}
    >
      {children}
    </Text>
  );
}

function renderBlock(block: Block, key: number): ReactNode {
  switch (block.t) {
    case "p":
      return <Paragraph key={key}>{block.c.map(renderInline)}</Paragraph>;
    case "h":
      return (
        <Heading key={key} level={block.level}>
          {block.c.map(renderInline)}
        </Heading>
      );
    case "code":
      return <CodeBlock key={key} lang={block.lang} code={block.v} />;
    case "quote":
      return <Quote key={key}>{block.c.map(renderBlock)}</Quote>;
    case "list":
      return <ListBlock key={key} list={block} />;
    case "table":
      return <TableBlock key={key} table={block} />;
    case "hr":
      return <View key={key} className="my-3 h-px bg-line" />;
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
      return <Details key={key} block={block} />;
    case "notes":
      return <NotesBlock key={key} items={block.items} />;
  }
}

function Quote({ children }: { children: ReactNode }) {
  return <View className={`gap-3 border-s-2 ps-3 opacity-80 ${useGround().line}`}>{children}</View>;
}

function ListBlock({ list }: { list: Extract<Block, { t: "list" }> }) {
  const { t } = useTranslation();
  const ground = useGround();
  return (
    <View className="gap-1.5">
      {list.items.map((item, index) => {
        const task = item.checked !== null;
        return (
          <View key={index} className="flex-row gap-2">
            {/* A task's box stands for its bullet; a numbered task keeps its number. */}
            {task && !list.ordered ? null : (
              <Text
                className={`min-w-4 text-end font-regular text-body ${ground.quiet}`}
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {list.ordered ? `${list.start + index}.` : "•"}
              </Text>
            )}
            {task ? (
              <View
                accessible
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.checked === true, disabled: true }}
                accessibilityLabel={t(item.checked ? "chat.task.done" : "chat.task.open")}
                className="pt-0.5"
              >
                <Icon icon={item.checked ? SquareCheck : Square} tone={ground.icon} />
              </View>
            ) : null}
            <View className="min-w-0 flex-1 gap-2">{item.c.map(renderBlock)}</View>
          </View>
        );
      })}
    </View>
  );
}

const CALLOUT: Record<CalloutKind, { box: string; icon: LucideIcon; tone: IconTone }> = {
  note: { box: "bg-fill-1", icon: Info, tone: "ink-2" },
  tip: { box: "bg-fill-1", icon: Lightbulb, tone: "success" },
  important: { box: "bg-fill-1", icon: CircleAlert, tone: "ink" },
  warning: { box: "bg-warning-soft", icon: TriangleAlert, tone: "warning" },
  caution: { box: "bg-danger-soft", icon: OctagonAlert, tone: "danger" },
};

/** A GitHub alert: its kind named first, its words after. A note, so it is never announced. */
function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const { t } = useTranslation();
  const ground = useGround();
  const { box, icon, tone } = CALLOUT[kind];
  const own = ground.icon === "accent-ink";
  return (
    <View className={`flex-row gap-3 rounded-xl px-4 py-3 ${own ? ground.fill : box}`}>
      <Icon icon={icon} tone={own ? ground.icon : tone} />
      <View className="min-w-0 flex-1 gap-2">
        <Text className={`font-strong text-body ${ground.text}`}>{t(`chat.callout.${kind}`)}</Text>
        {children}
      </View>
    </View>
  );
}

function Details({ block }: { block: Extract<Block, { t: "details" }> }) {
  const ground = useGround();
  const [open, setOpen] = useState(block.open);
  return (
    <View className={`rounded-xl ${ground.fill}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-11 flex-row items-center gap-2 px-3.5 py-2"
      >
        <Icon icon={open ? ChevronDown : ChevronRight} size={16} tone={ground.icon} />
        <Text className={`shrink font-strong text-body ${ground.text}`}>
          {block.summary.map(renderInline)}
        </Text>
      </Pressable>
      {open ? <View className="gap-3 px-3.5 pt-1 pb-3">{block.c.map(renderBlock)}</View> : null}
    </View>
  );
}

/** A citation of a footnote: its number, which opens the note over the chat. */
function NoteRef({ n }: { n: number }) {
  const { t } = useTranslation();
  const open = useContext(OpenNote);
  return (
    <Text
      accessibilityRole="link"
      accessibilityLabel={t("chat.notes.cite", { n })}
      onPress={() => open(n)}
      className={`text-caption ${useGround().link}`}
    >
      {` ${n} `}
    </Text>
  );
}

/** The footnotes a reply cites, under a hairline at its end. */
function NotesBlock({ items }: { items: Notes }) {
  const { t } = useTranslation();
  const ground = useGround();
  return (
    <View
      accessibilityLabel={t("chat.notes.label")}
      className={`gap-1 border-t pt-3 ${ground.line}`}
    >
      {items.map((item) => (
        <Text key={item.n} className={`font-regular text-footnote ${ground.quiet}`}>
          {`${item.n}. `}
          {item.c.map(renderInline)}
        </Text>
      ))}
    </View>
  );
}

const KIND_CLASS: Record<CodeTokenKind, string> = {
  plain: "",
  keyword: "text-code-keyword",
  string: "text-code-string",
  number: "text-code-number",
  name: "text-code-name",
  type: "text-code-type",
  comment: "text-ink-2",
  added: "text-success",
  removed: "text-danger",
};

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
          <Text key={index} className={KIND_CLASS[token.kind]}>
            {token.text}
          </Text>
        ),
      )}
      {code.slice(done.code.length)}
    </>
  );
}

/** Code with its language named, coloured where the language is known, and a copy button. */
export function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const shown = useHighlighted(lang, code);
  return (
    <View className="overflow-hidden rounded-xl border border-line-strong bg-sunken">
      <View className="min-h-11 flex-row items-center justify-between gap-2 ps-4 pe-1">
        <Text style={MONO} numberOfLines={1} className="shrink text-caption text-ink-2">
          {lang}
        </Text>
        <Button
          variant="quiet"
          size="sm"
          icon={copied ? Check : Copy}
          accessibilityLabel={t(copied ? "chat.code.copied" : "chat.code.copy")}
          onPress={() => void copy(code)}
        >
          {copied ? t("chat.code.copied") : t("chat.actions.copy")}
        </Button>
      </View>
      <Text style={MONO} className="px-4 pt-0.5 pb-3.5 text-footnote text-ink">
        {shown}
      </Text>
    </View>
  );
}

/** Room for one letter of a cell, and the least and most a column takes, before its text wraps. */
const LETTER = 8;
const NARROW = 72;
const BROAD = 240;

/** A table that scrolls sideways, with ways to copy it as Markdown or as CSV for a spreadsheet. */
function TableBlock({ table }: { table: Extract<Block, { t: "table" }> }) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const ground = useGround();
  const widths = table.head.map((head, column) => {
    const longest = Math.max(
      ...[head, ...table.rows.map((row) => row[column] ?? [])].map(
        (cell) => plainText([{ t: "p", c: cell }]).length,
      ),
    );
    return Math.min(BROAD, Math.max(NARROW, longest * LETTER + 28)) * Math.min(fontScale, 1.6);
  });
  const cells = (row: Inline[][], look: string) =>
    widths.map((width, column) => (
      <Text
        key={column}
        style={{ width, flexGrow: 1, textAlign: alignOf(table.align[column]) }}
        className={`px-3.5 py-2 ${look}`}
      >
        {row[column]?.map(renderInline)}
      </Text>
    ));
  return (
    <View className="gap-1">
      <ScrollView
        horizontal
        nestedScrollEnabled
        contentContainerStyle={{ minWidth: "100%" }}
        className={`rounded-xl border ${ground.line}`}
      >
        <View className="grow">
          <View className={`flex-row ${ground.fill}`}>
            {cells(table.head, `font-strong text-footnote ${ground.quiet}`)}
          </View>
          {table.rows.map((row, index) => (
            <View key={index} className={`flex-row border-t ${ground.line}`}>
              {cells(row, `font-regular text-subhead ${ground.text}`)}
            </View>
          ))}
        </View>
      </ScrollView>
      <View className="flex-row flex-wrap justify-end gap-1">
        <CopyButton text={() => tableMarkdown(table)} label={t("chat.table.copyMarkdown")} />
        <CopyButton text={() => tableCsv(table)} label={t("chat.table.copyCsv")} />
      </View>
    </View>
  );
}

/** React Native has no logical side for text, so the start of a cell is named by the direction. */
function alignOf(align: "left" | "center" | "right" | null | undefined) {
  if (align) return align;
  return I18nManager.isRTL ? "right" : "left";
}

function CopyButton({ text, label }: { text: () => string; label: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <Button
      variant="quiet"
      size="sm"
      icon={copied ? Check : Copy}
      onPress={() => void copy(text())}
    >
      {copied ? t("chat.code.copied") : label}
    </Button>
  );
}
