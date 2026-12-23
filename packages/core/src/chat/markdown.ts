import {
  Lexer,
  Marked,
  type MarkedToken,
  type Token,
  type TokenizerExtension,
  type TokenizerStartFunction,
  type Tokens,
  type TokensList,
} from "marked";

import { withoutCallMarks } from "../voice/spoken.ts";
import { appPage, type AppPage } from "./pages.ts";
import { readViewFence, viewText, type ViewUse } from "./views.ts";
import { readWidget, WIDGET_KINDS, widgetText, type Widget } from "./widgets.ts";

/**
 * A Bot's Markdown as a small tree every client renders with its own components. Raw HTML in the
 * source stays text (a `<details>` block alone is read, as a fold): nothing a Bot writes becomes
 * markup, and remote images are never loaded (an image becomes a link to it). Maths stays TeX
 * source, a diagram its Mermaid source, a preview the file it names and a widget its figures, for
 * each client's own renderer.
 */
export type Inline =
  | { t: "text"; v: string }
  /** TeX between `$…$` or `\(…\)`; `display` for `$$…$$` or `\[…\]` inside a line. */
  | { t: "math"; v: string; display: boolean }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "del"; c: Inline[] }
  | { t: "code"; v: string }
  /**
   * `href` is null when the link's address is not one a client may open; `page` is the app page a
   * relative address names, which opens inside the app.
   */
  | { t: "link"; href: string | null; page?: AppPage; c: Inline[] }
  | { t: "br" }
  /** A `[^label]` citing a footnote the reply defines, numbered in the order first cited. */
  | { t: "note"; n: number };

/** The kinds of a GitHub alert (`> [!NOTE]`), each drawn as a callout. */
export const CALLOUT_KINDS = ["note", "tip", "important", "warning", "caution"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: number; c: Inline[] }
  | { t: "code"; lang: string; v: string }
  | { t: "quote"; c: Block[] }
  | {
      t: "list";
      ordered: boolean;
      start: number;
      items: { checked: boolean | null; c: Block[] }[];
    }
  | {
      t: "table";
      align: ("left" | "center" | "right" | null)[];
      head: Inline[][];
      rows: Inline[][][];
    }
  | { t: "hr" }
  /** A display formula: a `$$…$$` or `\[…\]` block, or a `math` code fence. */
  | { t: "math"; v: string }
  /** A `mermaid` code fence. */
  | { t: "diagram"; v: string }
  /**
   * A `::preview{file="…"}` line: the file drawn live in the reply (Hermes's directive). `height`
   * is the starting height in pixels the Bot asked for, if any.
   */
  | { t: "preview"; file: string; height: number | null }
  /**
   * Widget lines one after another (`::metric{…}`, `::goal{…}`): cards laid out side by side; a
   * line that cannot be read is an empty card in its place.
   */
  | { t: "widgets"; items: Widget[] }
  /** A ```view <name> fence: the reply's data drawn by the registered view of that name. */
  | ({ t: "view" } & ViewUse)
  /** A paragraph that is one link to an app page: a card that opens the page. */
  | { t: "page"; page: AppPage; c: Inline[] }
  /** A quote that opens with `[!NOTE]` (or TIP, IMPORTANT, WARNING, CAUTION): a callout. */
  | { t: "callout"; kind: CalloutKind; c: Block[] }
  /** A `<details>` block: its `<summary>` shows, the rest stays folded until opened. */
  | { t: "details"; open: boolean; summary: Inline[]; c: Block[] }
  /** The footnotes the reply cites, at its end, in the order first cited. */
  | { t: "notes"; items: { n: number; c: Inline[] }[] };

const KNOWN = new Set([
  "blockquote",
  "br",
  "checkbox",
  "code",
  "codespan",
  "def",
  "del",
  "em",
  "escape",
  "heading",
  "hr",
  "html",
  "image",
  "link",
  "list",
  "list_item",
  "paragraph",
  "space",
  "strong",
  "table",
  "text",
]);

// marked's token union includes an open `Generic` shape for extension tokens; Novogent's own are
// read by `ownToken`, and every other token is one of the named ones.
const isMarked = (token: Token): token is MarkedToken => KNOWN.has(token.type);

// A widget token carries what `readWidget` made of its line (the `widget` tokenizer below).
const WIDGET_TOKEN_KINDS: readonly unknown[] = [...WIDGET_KINDS, "unread"];
const isWidget = (value: unknown): value is Widget =>
  typeof value === "object" &&
  value !== null &&
  "kind" in value &&
  WIDGET_TOKEN_KINDS.includes(value.kind);

type Own =
  | { type: "math"; raw: string; text: string; display: boolean }
  | { type: "preview"; raw: string; file: string; height: number | null }
  | { type: "widget"; raw: string; widget: Widget; problem: string | null }
  | { type: "details"; raw: string; open: boolean; summary: string; body: string }
  | { type: "footnote"; raw: string; label: string; text: string }
  | { type: "fnref"; raw: string; label: string };

function ownToken(token: Token): Own | null {
  const value: Record<string, unknown> = { ...token };
  const { raw } = token;
  if (value.type === "math" && typeof value.text === "string")
    return { type: "math", raw, text: value.text, display: value.display === true };
  if (value.type === "preview" && typeof value.file === "string")
    return {
      type: "preview",
      raw,
      file: value.file,
      height: typeof value.height === "number" ? value.height : null,
    };
  if (value.type === "widget" && isWidget(value.widget))
    return {
      type: "widget",
      raw,
      widget: value.widget,
      problem: typeof value.problem === "string" ? value.problem : null,
    };
  if (
    value.type === "details" &&
    typeof value.summary === "string" &&
    typeof value.body === "string"
  )
    return {
      type: "details",
      raw,
      open: value.open === true,
      summary: value.summary,
      body: value.body,
    };
  if (
    value.type === "footnote" &&
    typeof value.label === "string" &&
    typeof value.text === "string"
  )
    return { type: "footnote", raw, label: value.label, text: value.text };
  if (value.type === "fnref" && typeof value.label === "string")
    return { type: "fnref", raw, label: value.label };
  return null;
}

/** The tallest start a preview may ask for, as Hermes caps it. */
const PREVIEW_MAX_HEIGHT = 1200;

/** A directive's `key="value"` pairs; a value without quotes, as a Bot sometimes writes it, counts. */
function directiveAttributes(source: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of source.matchAll(/(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))/g))
    if (match[1]) attributes.set(match[1], match[2] ?? match[3] ?? match[4] ?? "");
  return attributes;
}

function previewAttributes(source: string): { file: string; height: number | null } | null {
  const attributes = directiveAttributes(source);
  const file = attributes.get("file")?.trim();
  if (!file) return null;
  const height = Number.parseInt(attributes.get("height") ?? "", 10);
  return {
    file,
    height: Number.isFinite(height) && height > 0 ? Math.min(height, PREVIEW_MAX_HEIGHT) : null,
  };
}

// A dollar opens maths only before a non-space and closes it only after one, not before a digit,
// so prices ("$5 and $10") stay text; a backslash keeps a dollar literal.
const INLINE_MATH = [
  { pattern: /^\$\$(?!\$)([^$]+?)\$\$/, display: true },
  { pattern: /^\\\[([\s\S]+?)\\\]/, display: true },
  { pattern: /^\\\(([\s\S]+?)\\\)/, display: false },
  { pattern: /^\$(?=[^\s$])((?:\\.|[^\\$\n])+?)(?<=[^\s\\])\$(?!\d)/, display: false },
];

const inlineMath: TokenizerExtension = {
  name: "math",
  level: "inline",
  start: (source) => {
    const at = source.search(/\$|\\[([]/);
    return at < 0 ? undefined : at;
  },
  tokenizer: (source) => {
    for (const { pattern, display } of INLINE_MATH) {
      const match = pattern.exec(source);
      const tex = match?.[1]?.trim();
      if (match && tex) return { type: "math", raw: match[0], text: tex, display };
    }
    return undefined;
  },
};

const BLOCK_MATH = [
  { open: "$$", close: /\$\$[ \t]*(?:\n|$)/ },
  { open: "\\[", close: /\\\][ \t]*(?:\n|$)/ },
];
/** How far a formula is looked for its end, so that many left open do not each read the whole reply. */
const FORMULA_MAX = 5000;

const blockMath: TokenizerExtension = {
  name: "math",
  level: "block",
  tokenizer: (source) => {
    const delimiters = BLOCK_MATH.find(({ open }) => source.startsWith(open));
    const end = delimiters?.close.exec(source.slice(3, 3 + FORMULA_MAX));
    if (!end) return undefined;
    const text = source.slice(2, 3 + end.index).trim();
    const closed = /^..[ \t]*(?:\n+|$)/.exec(source.slice(3 + end.index));
    if (!text || !closed) return undefined;
    const raw = source.slice(0, 3 + end.index) + closed[0];
    return { type: "math", raw, text, display: true };
  },
};

const preview: TokenizerExtension = {
  name: "preview",
  level: "block",
  tokenizer: (source) => {
    const match = /^::preview\{([^}\n]*)\}[ \t]*(?:\n+|$)/.exec(source);
    const attributes = match ? previewAttributes(match[1] ?? "") : null;
    return match && attributes ? { type: "preview", raw: match[0], ...attributes } : undefined;
  },
};

// A line naming no widget (`::preview`, another surface's directive) is left to the others.
const widget: TokenizerExtension = {
  name: "widget",
  level: "block",
  tokenizer: (source) => {
    const match = /^::([a-z]+)\{([^}\n]*)\}[ \t]*(?:\n+|$)/.exec(source);
    const read = match ? readWidget(match[1] ?? "", directiveAttributes(match[2] ?? "")) : null;
    if (!match || !read) return undefined;
    return {
      type: "widget",
      raw: match[0],
      widget: read.widget,
      problem: read.ok ? null : read.problem,
    };
  },
};

// A fold still being written (no `</details>` yet) runs to the end, so a streaming reply shows it
// folding rather than its tags; a fold inside a fold is not read.
const details: TokenizerExtension = {
  name: "details",
  level: "block",
  tokenizer: (source) => {
    const match =
      /^<details(\s[^>\n]*)?>[ \t]*\n?(?:[ \t]*<summary>([\s\S]*?)<\/summary>)?([\s\S]*?)(?:<\/details>[ \t]*(?:\n+|$)|$(?![\s\S]))/i.exec(
        source,
      );
    if (!match) return undefined;
    return {
      type: "details",
      raw: match[0],
      open: /\sopen\b/i.test(match[1] ?? ""),
      summary: (match[2] ?? "").trim(),
      body: (match[3] ?? "").trim(),
    };
  },
};

// A footnote's text runs on over the lines indented under it, as GitHub reads one.
const footnote: TokenizerExtension = {
  name: "footnote",
  level: "block",
  tokenizer: (source) => {
    const match = /^\[\^([^\]\s]+)\]:[ \t]*([^\n]*(?:\n(?: {2,}|\t)[^\n]*)*)(?:\n+|$)/.exec(source);
    return match?.[1]
      ? { type: "footnote", raw: match[0], label: match[1], text: (match[2] ?? "").trim() }
      : undefined;
  },
};

const footnoteRef: TokenizerExtension = {
  name: "fnref",
  level: "inline",
  start: (source) => {
    const at = source.indexOf("[^");
    return at < 0 ? undefined : at;
  },
  tokenizer: (source) => {
    const match = /^\[\^([^\]\s]+)\]/.exec(source);
    return match?.[1] ? { type: "fnref", raw: match[0], label: match[1] } : undefined;
  },
};

const BLOCKS = [preview, widget, details, footnote, blockMath];

// The next line that may open one of `BLOCKS`, or the blank line or heading that ends the paragraph.
const NEXT_BLOCK = /\n(?=(\n|#{1,6} )|\$\$|\\\[|::[a-z]+\{|<details[\s>]|\[\^[^\]\s]+\]:)/gi;

/**
 * Where a paragraph ends at one of `BLOCKS`. marked cuts it there and joins the pieces again when
 * no block follows, copying them each time, so only a line that reads as a block counts. marked
 * asks for each paragraph, and what follows is the same text until the place found last, so that
 * place is kept and no line is tried twice.
 */
const blockStart: TokenizerStartFunction = function (source) {
  const lexer = this.lexer instanceof BoundedLexer ? this.lexer : null;
  if (!lexer) return undefined;
  if (!lexer.next || lexer.next.left > source.length)
    lexer.next = nextStop(source, lexer.limits, (rest) =>
      BLOCKS.some((block) => block.tokenizer.call(this, rest, [])),
    );
  return lexer.next.block ? source.length - lexer.next.left + 1 : undefined;
};

/** A line that ends the paragraphs before it, and how much text is left from the end of theirs. */
interface Stop {
  left: number;
  /** Whether one of `BLOCKS` stands there; a paragraph ends by itself anywhere else. */
  block: boolean;
}

function nextStop(source: string, limits: Limits, opens: (rest: string) => boolean): Stop {
  for (const next of source.matchAll(NEXT_BLOCK)) {
    const left = source.length - next.index;
    if (next[1]) return { left, block: false };
    limits.work += Math.min(left, FORMULA_MAX);
    if (limits.work > SPAN_WORK) break;
    if (opens(source.slice(next.index + 1))) return { left, block: true };
  }
  return { left: 0, block: false };
}

const marked = new Marked({
  gfm: true,
  breaks: true,
  // marked asks each extension that has a `start`, and one answer covers all the blocks.
  extensions: [
    ...BLOCKS.map((block, at) => (at === 0 ? { ...block, start: blockStart } : block)),
    inlineMath,
    footnoteRef,
  ],
});

/** Blocks and spans open inside one another at most this deep; what lies deeper stays text. */
const MAX_DEPTH = 32;

/**
 * What the paragraphs of one reply may cost together, in marks times characters: marked reads a
 * paragraph again from each mark that never closes, and looks behind each line that may open a
 * block. Past it a paragraph stays text and ends at no block.
 */
const SPAN_WORK = 50_000_000;
const SPAN_MARK = /[*_~[`$<]|\\[([]/g;

/** How deep the reading of a reply is and what its paragraphs have cost so far. */
interface Limits {
  depth: number;
  work: number;
}

/** marked's lexer within `Limits`, so no reply overflows the stack or holds the thread. */
class BoundedLexer extends Lexer {
  readonly limits: Limits;
  /** What `blockStart` found last in the text `blockTokens` is reading. */
  next: Stop | null = null;

  constructor(limits: Limits) {
    super(marked.defaults);
    this.limits = limits;
  }

  override blockTokens(src: string, tokens?: Token[], clipped?: boolean): Token[];
  override blockTokens(src: string, tokens?: TokensList, clipped?: boolean): TokensList;
  override blockTokens(src: string, tokens: Token[] = [], clipped?: boolean): Token[] {
    if (this.limits.depth >= MAX_DEPTH) {
      if (src.trim())
        tokens.push({ type: "paragraph", raw: src, text: src, tokens: textTokens(src) });
      return tokens;
    }
    const outer = this.next;
    this.next = null;
    this.limits.depth += 1;
    super.blockTokens(src, tokens, clipped);
    this.limits.depth -= 1;
    this.next = outer;
    return tokens;
  }

  override inlineTokens(src: string, tokens: Token[] = []): Token[] {
    const work = (src.match(SPAN_MARK)?.length ?? 0) * src.length;
    if (this.limits.depth >= MAX_DEPTH || this.limits.work + work > SPAN_WORK) {
      for (const token of textTokens(src)) tokens.push(token);
      return tokens;
    }
    this.limits.work += work;
    this.limits.depth += 1;
    super.inlineTokens(src, tokens);
    this.limits.depth -= 1;
    return tokens;
  }
}

/** Text as it was written, its line breaks kept. */
const textTokens = (src: string): Token[] =>
  src
    .split("\n")
    .flatMap((line, at): Token[] => [
      ...(at > 0 ? [{ type: "br", raw: "\n" }] : []),
      { type: "text", raw: line, text: line, escaped: false },
    ]);

const lex = (source: string, limits: Limits): Token[] => new BoundedLexer(limits).lex(source);

/** Only web and mail addresses open; anything else (`javascript:`, `data:`, relative) does not. */
export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  if (/^mailto:[^\s]+$/i.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  apos: "'",
  nbsp: " ",
};

/** marked leaves a few entities escaped in text it already escaped; the tree holds plain text. */
const unescape = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_m, name: string) => ENTITIES[name] ?? _m);

/** A reply's footnotes: the text each label defines, and the number each got when first cited. */
interface Notes {
  defs: Map<string, string>;
  order: Map<string, number>;
  limits: Limits;
  /** Filled only when a caller asks what the reply named and what showed other than meant. */
  report?: MarkdownReport;
}

/**
 * What a reply's Markdown names beyond its words, as the chat reads it: the files its preview lines
 * draw, HTML elements that show as their own text, pictures that show only as links, widget
 * lines that show as text, with what is wrong with each, and the views it draws with their data.
 */
export interface MarkdownReport {
  previews: string[];
  html: string[];
  pictures: string[];
  widgets: string[];
  views: ViewUse[];
}

// HTML a Bot means as markup; any other `<word>` (a placeholder such as `<profile>`) reads as text.
const HTML_ELEMENTS = new Set(
  (
    "a abbr article aside b blockquote br button canvas center code dd del div dl dt em embed " +
    "figure font footer form h1 h2 h3 h4 h5 h6 header hr i iframe img input ins kbd label li " +
    "mark nav ol p pre s script section select small span strong style sub summary sup svg " +
    "table tbody td textarea tfoot th thead tr u ul video audio source"
  ).split(" "),
);

function reportHtml(raw: string, notes: Notes): void {
  const tag = /^<\/?([a-z][a-z0-9]*)\b/i.exec(raw.trim())?.[1]?.toLowerCase();
  if (notes.report && tag && HTML_ELEMENTS.has(tag)) notes.report.html.push(`<${tag}>`);
}

function cite(label: string, notes: Notes): Inline | null {
  if (!notes.defs.has(label)) return null;
  const n = notes.order.get(label) ?? notes.order.size + 1;
  notes.order.set(label, n);
  return { t: "note", n };
}

/** One line of Markdown (a summary, a footnote) as inline nodes. */
function lineInlines(text: string, notes: Notes): Inline[] {
  const [first] = lex(text, notes.limits);
  if (first && isMarked(first) && first.type === "paragraph") return inlines(first.tokens, notes);
  return text ? [{ t: "text", v: text }] : [];
}

function inlines(tokens: Token[] | undefined, notes: Notes): Inline[] {
  const out: Inline[] = [];
  for (const token of tokens ?? []) {
    const own = ownToken(token);
    if (own?.type === "math") {
      out.push({ t: "math", v: own.text, display: own.display });
      continue;
    }
    if (own?.type === "fnref") {
      out.push(cite(own.label, notes) ?? { t: "text", v: own.raw });
      continue;
    }
    if (own) {
      out.push({ t: "text", v: own.raw });
      continue;
    }
    if (!isMarked(token)) continue;
    switch (token.type) {
      case "text":
        if (token.tokens?.length) out.push(...inlines(token.tokens, notes));
        else out.push({ t: "text", v: unescape(token.text) });
        break;
      case "escape":
        out.push({ t: "text", v: unescape(token.text) });
        break;
      case "strong":
        out.push({ t: "strong", c: inlines(token.tokens, notes) });
        break;
      case "em":
        out.push({ t: "em", c: inlines(token.tokens, notes) });
        break;
      case "del":
        out.push({ t: "del", c: inlines(token.tokens, notes) });
        break;
      case "codespan":
        out.push({ t: "code", v: unescape(token.text) });
        break;
      case "br":
        out.push({ t: "br" });
        break;
      case "link": {
        const page = appPage(token.href);
        out.push({
          t: "link",
          href: page ? null : safeHref(token.href),
          ...(page ? { page } : {}),
          c: inlines(token.tokens, notes),
        });
        break;
      }
      case "image":
        // A picture with no address is one the server took out to hand over: it shows under the reply.
        if (!token.href.trim()) break;
        notes.report?.pictures.push(token.href);
        out.push({
          t: "link",
          href: safeHref(token.href),
          c: [{ t: "text", v: token.text || token.href }],
        });
        break;
      case "html":
        reportHtml(token.raw, notes);
        out.push({ t: "text", v: token.raw });
        break;
      default:
        out.push({ t: "text", v: token.raw });
    }
  }
  return out;
}

const ALERT = /^\[!(\w+)\][ \t]*(?:\n|$)/;

/** The blocks inside another one, read from their tokens or, where marked read none, their source. */
function blocksInside(inside: Token[] | string, notes: Notes): Block[] {
  notes.limits.depth += 1;
  const out = blocks(typeof inside === "string" ? lex(inside, notes.limits) : inside, notes);
  notes.limits.depth -= 1;
  return out;
}

function blocks(tokens: Token[], notes: Notes): Block[] {
  const out: Block[] = [];
  for (const token of tokens) {
    const own = ownToken(token);
    if (own?.type === "math") {
      out.push({ t: "math", v: own.text });
      continue;
    }
    if (own?.type === "preview") {
      notes.report?.previews.push(own.file);
      out.push({ t: "preview", file: own.file, height: own.height });
      continue;
    }
    if (own?.type === "widget") {
      if (own.problem) notes.report?.widgets.push(own.problem);
      const last = out.at(-1);
      if (last?.t === "widgets") last.items.push(own.widget);
      else out.push({ t: "widgets", items: [own.widget] });
      continue;
    }
    if (own?.type === "details") {
      out.push({
        t: "details",
        open: own.open,
        summary: lineInlines(own.summary, notes),
        c: blocksInside(own.body, notes),
      });
      continue;
    }
    if (own?.type === "footnote") {
      if (!notes.defs.has(own.label)) notes.defs.set(own.label, own.text);
      continue;
    }
    if (!isMarked(token)) continue;
    switch (token.type) {
      case "space":
      case "def":
        break;
      case "paragraph": {
        const c = inlines(token.tokens, notes);
        const only = c.filter((node) => node.t !== "text" || node.v.trim() !== "");
        const link = only.length === 1 ? only[0] : undefined;
        if (link?.t === "link" && link.page) out.push({ t: "page", page: link.page, c: link.c });
        else out.push({ t: "p", c });
        break;
      }
      case "text":
        // Loose text at block level (inside a tight list item).
        out.push({
          t: "p",
          c: token.tokens?.length
            ? inlines(token.tokens, notes)
            : [{ t: "text", v: unescape(token.text) }],
        });
        break;
      case "heading":
        out.push({
          t: "h",
          level: Math.min(Math.max(token.depth, 1), 6),
          c: inlines(token.tokens, notes),
        });
        break;
      case "code": {
        const lang = (token.lang ?? "").trim().split(/\s/)[0] ?? "";
        const kind = lang.toLowerCase();
        if (kind === "math" && token.text.trim()) out.push({ t: "math", v: token.text.trim() });
        else if (kind === "mermaid" && token.text.trim()) out.push({ t: "diagram", v: token.text });
        else if (kind === "view") {
          const view = readViewFence(token.lang ?? "", token.text);
          notes.report?.views.push(view);
          out.push({ t: "view", ...view });
        } else out.push({ t: "code", lang, v: token.text });
        break;
      }
      case "blockquote": {
        const alert = ALERT.exec(token.text);
        const kind = CALLOUT_KINDS.find((each) => each === alert?.[1]?.toLowerCase());
        if (alert && kind)
          out.push({
            t: "callout",
            kind,
            c: blocksInside(token.text.slice(alert[0].length), notes),
          });
        else out.push({ t: "quote", c: blocksInside(token.tokens, notes) });
        break;
      }
      case "list":
        out.push({
          t: "list",
          ordered: token.ordered,
          start: typeof token.start === "number" ? token.start : 1,
          items: token.items.map((item: Tokens.ListItem) => ({
            checked: item.task ? (item.checked ?? false) : null,
            c: blocksInside(
              item.tokens.filter((each) => each.type !== "checkbox"),
              notes,
            ),
          })),
        });
        break;
      case "table":
        out.push({
          t: "table",
          align: token.align,
          head: token.header.map((cell) => inlines(cell.tokens, notes)),
          rows: token.rows.map((row) => row.map((cell) => inlines(cell.tokens, notes))),
        });
        break;
      case "hr":
        out.push({ t: "hr" });
        break;
      case "html":
        reportHtml(token.raw, notes);
        out.push({ t: "p", c: [{ t: "text", v: token.raw.trimEnd() }] });
        break;
      default:
        out.push({ t: "p", c: [{ t: "text", v: token.raw }] });
    }
  }
  return out;
}

/**
 * Parses a Bot's Markdown (GitHub style; a single newline stays a line break). Footnotes the reply
 * cites follow it as one `notes` block; a citation of a footnote it never defines stays text.
 */
export function parseMarkdown(source: string): Block[] {
  return parse(source);
}

/** What a reply names and what it shows other than its author meant, read as `parseMarkdown` reads it. */
export function markdownReport(source: string): MarkdownReport {
  const report: MarkdownReport = { previews: [], html: [], pictures: [], widgets: [], views: [] };
  parse(source, report);
  return {
    previews: [...new Set(report.previews)],
    html: [...new Set(report.html)],
    pictures: [...new Set(report.pictures)],
    widgets: [...new Set(report.widgets)],
    views: report.views,
  };
}

function parse(source: string, report?: MarkdownReport): Block[] {
  const limits = { depth: 0, work: 0 };
  const notes: Notes = { defs: new Map(), order: new Map(), limits, report };
  const tokens = lex(source, limits);
  for (const token of tokens) {
    const own = ownToken(token);
    if (own?.type === "footnote" && !notes.defs.has(own.label)) notes.defs.set(own.label, own.text);
  }
  const tree = blocks(tokens, notes);
  if (notes.order.size === 0) return tree;
  // A footnote may cite another, which then joins the list after the ones cited before it.
  const labels = [...notes.order.keys()];
  const items: { n: number; c: Inline[] }[] = [];
  for (let index = 0; index < labels.length; index++) {
    items.push({ n: index + 1, c: lineInlines(notes.defs.get(labels[index] ?? "") ?? "", notes) });
    if (notes.order.size > labels.length)
      labels.push(...[...notes.order.keys()].slice(labels.length));
  }
  return [...tree, { t: "notes", items }];
}

function inlineText(nodes: Inline[]): string {
  return nodes
    .map((node) =>
      node.t === "text" || node.t === "code" || node.t === "math"
        ? node.v
        : node.t === "br"
          ? "\n"
          : node.t === "note"
            ? ""
            : inlineText(node.c),
    )
    .join("");
}

/** The words a person reads in the rendered Markdown: link text but not addresses, code but not fences. */
export function plainText(tree: Block[]): string {
  return tree
    .map((block): string => {
      switch (block.t) {
        case "p":
        case "h":
          return inlineText(block.c);
        case "code":
        case "math":
        case "diagram":
          return block.v;
        case "preview":
          return "";
        case "widgets":
          return block.items.map(widgetText).filter(Boolean).join("\n\n");
        case "view":
          return viewText(block.data);
        case "page":
          return inlineText(block.c);
        case "quote":
        case "callout":
          return plainText(block.c);
        case "details":
          return [inlineText(block.summary), plainText(block.c)].filter(Boolean).join("\n\n");
        case "list":
          return block.items.map((item) => plainText(item.c)).join("\n");
        case "table":
          return [block.head, ...block.rows].map((row) => row.map(inlineText).join(" ")).join("\n");
        case "notes":
          return block.items.map((item) => `${item.n}. ${inlineText(item.c)}`).join("\n");
        case "hr":
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

type Table = Extract<Block, { t: "table" }>;

function inlineMarkdown(nodes: Inline[]): string {
  return nodes
    .map((node): string => {
      switch (node.t) {
        case "text":
          return node.v;
        case "math":
          return node.display ? `$$${node.v}$$` : `$${node.v}$`;
        case "code":
          return `\`${node.v}\``;
        case "strong":
          return `**${inlineMarkdown(node.c)}**`;
        case "em":
          return `*${inlineMarkdown(node.c)}*`;
        case "del":
          return `~~${inlineMarkdown(node.c)}~~`;
        case "link": {
          const href = node.href ?? node.page?.path;
          return href ? `[${inlineMarkdown(node.c)}](${href})` : inlineMarkdown(node.c);
        }
        case "br":
          return "<br>";
        case "note":
          return `[^${node.n}]`;
      }
    })
    .join("");
}

const RULE = { left: ":---", center: ":---:", right: "---:" } as const;

/** A table as Markdown again, its formatting and column alignment kept, for the clipboard. */
export function tableMarkdown(table: Table): string {
  const row = (cells: Inline[][]) =>
    `| ${cells.map((cell) => inlineMarkdown(cell).replaceAll("|", "\\|")).join(" | ")} |`;
  const rule = table.head.map((_, index) => {
    const align = table.align[index];
    return align ? RULE[align] : "---";
  });
  return [row(table.head), `| ${rule.join(" | ")} |`, ...table.rows.map(row)].join("\n");
}

/** A table as CSV (RFC 4180) of the words each cell shows, for a spreadsheet. */
export function tableCsv(table: Table): string {
  const field = (cell: Inline[]) => {
    const text = inlineText(cell);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [table.head, ...table.rows].map((cells) => cells.map(field).join(",")).join("\r\n");
}

const UNREAD = new Set<Block["t"]>(["code", "hr", "diagram", "preview", "view", "notes"]);

/**
 * The words a person reads first in a Bot's Markdown, for a note or a list's second line: no
 * formatting marks, call marks or link addresses, and no code blocks, diagrams, previews, views,
 * rules or footnotes, which say little out of context.
 */
export function readableText(source: string): string {
  return plainText(parseMarkdown(withoutCallMarks(source)).filter((block) => !UNREAD.has(block.t)));
}

/**
 * The first paragraph of a Bot's Markdown as one line of words, for a list's second line: a list
 * or a quote that comes first counts as it, and headings, code, tables, widgets and previews are
 * passed over. Empty when it has none.
 */
export function openingLine(source: string): string {
  const first = parseMarkdown(withoutCallMarks(source)).find(
    (block) => block.t === "p" || block.t === "list" || block.t === "quote",
  );
  return first ? plainText([first]).replace(/\s+/g, " ").trim() : "";
}

/**
 * A table's delimiter row (`|---|:--:|`). Hermes keeps a chat's preview on one line, which leaves
 * a table there unparseable, so the row marks the pipes around it as a table's and not words.
 */
const DELIMITER_ROW = /\|(?:\s*:?-+:?\s*\|)+/g;

/**
 * Marks a preview cut mid-span leaves open (`**Added to`, `` `records/le``): the parser has read
 * every closed pair as formatting already, so what remains of these is never the writer's words.
 */
const OPEN_MARKS = /\*\*|__|`/g;

/**
 * A `::preview{…}` or widget line the parser could not read, because the preview's one line put
 * words beside it or the cut took its end: the call's own text, never the writer's words.
 */
const UNREAD_CALL = /::[a-z]+\{[^}\n]*(?:\}|$)/g;

/**
 * {@link readableText} as one line, read from a preview Hermes may have cut: a table flattened
 * onto one line reads as its cells' words, and a mark or a widget's call left open is dropped.
 */
export function readableLine(source: string): string {
  const text = source.match(DELIMITER_ROW)
    ? source.replace(DELIMITER_ROW, " ").replace(/\s*\|\s*/g, " ")
    : source;
  return readableText(text)
    .replace(UNREAD_CALL, "")
    .replace(OPEN_MARKS, "")
    .replace(/\s+/g, " ")
    .trim();
}
