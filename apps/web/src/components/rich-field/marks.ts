import { GFM, parser as commonmark, type MarkdownParser } from "@lezer/markdown";

/*
 * What to draw over the Markdown a person writes. The text itself never changes: a sign is hidden,
 * a line gets a look, and what is sent is exactly what was typed or pasted.
 */

// Left out: what a person's plain words fall into by accident (a line of dashes under a line makes
// a heading, four spaces make code) and markup, which no message draws.
const parser: MarkdownParser = commonmark.configure([
  GFM,
  {
    remove: [
      "SetextHeading",
      "IndentedCode",
      "HTMLBlock",
      "HTMLTag",
      "LinkReference",
      "Entity",
      "HardBreak",
    ],
  },
]);

export type Mark =
  /** Signs that are not shown, which the caret steps over and a deletion takes whole. */
  | { kind: "hide"; from: number; to: number }
  | { kind: "text"; from: number; to: number; look: TextLook }
  /** The look of the line that starts at `from`. */
  | { kind: "line"; from: number; look: string; depth: number; quotes: number }
  | { kind: "bullet"; from: number; to: number }
  | { kind: "number"; from: number; to: number }
  | { kind: "task"; from: number; to: number; done: boolean; at: number }
  | { kind: "table"; from: number; to: number; rows: string[][] };
export type TextLook = "strong" | "em" | "del" | "code" | "link" | "sign";

type Node = ReturnType<MarkdownParser["parse"]>["topNode"];

const LOOKS: Record<string, TextLook> = {
  StrongEmphasis: "strong",
  Emphasis: "em",
  Strikethrough: "del",
  InlineCode: "code",
};

const childrenOf = (node: Node): Node[] => {
  const out: Node[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) out.push(child);
  return out;
};

/** The words of a table's cell without the signs around them. */
function cellText(text: string, cell: Node): string {
  let out = "";
  let at = cell.from;
  const walk = (node: Node) => {
    for (const child of childrenOf(node)) {
      if (/(?:Mark|^URL|^LinkTitle)$/.test(child.name) && node.name !== "TableCell") {
        out += text.slice(at, child.from);
        at = child.to;
      } else walk(child);
    }
  };
  walk(cell);
  return (out + text.slice(at, cell.to)).trim();
}

/** What to draw over `text` while the caret stands at `caret`, or null with no caret in it. */
export function marksOf(text: string, caret: number | null): Mark[] {
  const marks: Mark[] = [];
  const lines = new Map<number, Extract<Mark, { kind: "line" }>>();
  const lineStart = (at: number) => text.lastIndexOf("\n", at - 1) + 1;
  const line = (at: number) => {
    const from = lineStart(at);
    const known = lines.get(from);
    if (known) return known;
    const made = { kind: "line" as const, from, look: "", depth: 0, quotes: 0 };
    lines.set(from, made);
    marks.push(made);
    return made;
  };
  const eachLine = (from: number, to: number, look: (start: number) => void) => {
    for (let at = lineStart(from); at <= to;) {
      look(at);
      const next = text.indexOf("\n", at);
      if (next === -1) break;
      at = next + 1;
    }
  };
  // The signs around words show while the caret is among them, so they can be changed.
  const inside = (node: Node) => caret !== null && caret > node.from && caret < node.to;
  const hide = (from: number, to: number) => {
    if (to > from) marks.push({ kind: "hide", from, to });
  };

  const walk = (node: Node, depth: number) => {
    const { name, from, to } = node;
    if (name === "Table") {
      const whole = lineStart(from) === from && (to === text.length || text[to] === "\n");
      if (whole && !(caret !== null && caret >= from && caret <= to)) {
        const rows = childrenOf(node)
          .filter((row) => row.name === "TableHeader" || row.name === "TableRow")
          .map((row) =>
            childrenOf(row)
              .filter((cell) => cell.name === "TableCell")
              .map((cell) => cellText(text, cell)),
          );
        marks.push({ kind: "table", from, to, rows });
      } else eachLine(from, to, (at) => void (line(at).look = "mono"));
      return;
    }
    if (name === "FencedCode") {
      eachLine(from, to, (at) => void (line(at).look = "code"));
      for (const child of childrenOf(node))
        if (child.name === "CodeMark" || child.name === "CodeInfo")
          marks.push({ kind: "text", from: child.from, to: child.to, look: "sign" });
        else if (child.name === "QuoteMark") quoteSign(child);
      return;
    }
    if (name === "HorizontalRule") {
      if (!(caret !== null && caret >= from && caret <= to)) line(from).look = "rule";
      return;
    }
    if (name === "Blockquote") eachLine(from, to, (at) => void (line(at).quotes += 1));
    if (name === "QuoteMark") return quoteSign(node);
    if (name === "ListItem") return listItem(node, depth + 1);
    const heading = /^ATXHeading(\d)$/.exec(name);
    if (heading) {
      const sign = node.firstChild;
      // A lone "#" may be the start of a tag; it is a heading once a space follows.
      if (sign && text[sign.to] === " ") {
        line(from).look = `h${Math.min(Number(heading[1]), 3)}`;
        hide(sign.from, sign.to + 1);
      }
    }
    if (name === "Escape") return inside(node) ? undefined : hide(from, from + 1);
    if (name === "Link" || name === "Image") {
      const parts = childrenOf(node);
      const words = parts.filter((part) => part.name === "LinkMark")[1];
      // Words in brackets without an address are just words in brackets.
      if (!words || !parts.some((part) => part.name === "URL")) return;
      const open = parts[0]?.to ?? from;
      marks.push({ kind: "text", from: open, to: words.from, look: "link" });
      // A title shows nowhere once sent, so the person sees it here.
      if (!inside(node) && !parts.some((part) => part.name === "LinkTitle")) {
        hide(from, open);
        hide(words.from, to);
      }
      for (const part of parts) if (part.to <= words.from) walk(part, depth);
      return;
    }
    const look = LOOKS[name];
    if (look) {
      const signs = childrenOf(node).filter(
        (part) => part.name.endsWith("Mark") && part.to > part.from,
      );
      const first = signs[0];
      const last = signs.at(-1);
      if (first && last && last.from >= first.to) {
        marks.push({ kind: "text", from: first.to, to: last.from, look });
        for (const sign of [first, last])
          if (inside(node))
            marks.push({ kind: "text", from: sign.from, to: sign.to, look: "sign" });
          else hide(sign.from, sign.to);
      }
    }
    for (const child of childrenOf(node)) walk(child, depth);
  };

  const quoteSign = ({ from, to }: Node) => {
    if (text[to] === " ") hide(from, to + 1);
    else hide(from, to);
  };

  const listItem = (node: Node, depth: number) => {
    const sign = node.firstChild;
    // Without its space "-" may be the start of "-5", and "1." the end of a sentence.
    if (sign?.name === "ListMark" && text[sign.to] === " ") {
      let start = sign.from;
      while (start > lineStart(sign.from) && /[ \t]/.test(text[start - 1] ?? "")) start -= 1;
      hide(start, sign.from);
      const own = line(sign.from);
      own.depth = depth;
      own.look = "item";
      const task = childrenOf(node).find((part) => part.name === "Task")?.firstChild;
      const end = sign.to + 1;
      if (task?.name === "TaskMarker" && task.from === end) {
        const done = /x/i.test(text.slice(task.from, task.to));
        const to = text[task.to] === " " ? task.to + 1 : task.to;
        marks.push({ kind: "task", from: sign.from, to, done, at: task.from + 1 });
      } else if (/\d/.test(text[sign.from] ?? ""))
        marks.push({ kind: "number", from: sign.from, to: end });
      else marks.push({ kind: "bullet", from: sign.from, to: end });
    }
    for (const child of childrenOf(node)) if (child !== sign) walk(child, depth);
  };

  walk(parser.parse(text).topNode, 0);
  return marks;
}

const LINE_SIGNS = /^((?:[ \t]*>[ ]?)*[ \t]*)(?:([-*+])|(\d{1,9})([.)]))( +)(\[[ xX]\] +)?/;
const QUOTE_SIGNS = /^(?:[ \t]*>[ ]?)+/;

/**
 * What a new line at `caret` writes: a list and a quote go on with their sign, the next number and
 * an open task; on an item without words the list ends instead.
 */
export function newLineAt(
  text: string,
  caret: number,
): { from: number; to: number; insert: string } {
  const from = text.lastIndexOf("\n", caret - 1) + 1;
  const before = text.slice(from, caret);
  const plain = { from: caret, to: caret, insert: "\n" };
  const fences = text.slice(0, from).match(/^[ \t]*(?:```|~~~)/gm)?.length ?? 0;
  if (fences % 2 === 1) return plain;
  const end = text.indexOf("\n", caret);
  const after = text.slice(caret, end === -1 ? text.length : end);
  const item = LINE_SIGNS.exec(before);
  const signs = item?.[0] ?? QUOTE_SIGNS.exec(before)?.[0];
  if (!signs) return plain;
  if (signs.length === before.length && !after.trim())
    return { from, to: caret, insert: item ? (item[1] ?? "") : "" };
  if (!item) return { ...plain, insert: `\n${signs}` };
  const [, lead = "", bullet, number, dot = ""] = item;
  const next = bullet ?? `${Number(number) + 1}${dot}`;
  return { ...plain, insert: `\n${lead}${next} ${item[6] ? "[ ] " : ""}` };
}

/** `text[from, to)` between `sign`s, or without them when it stands between them already. */
export function toggleSign(
  text: string,
  from: number,
  to: number,
  sign: "**" | "*",
): { from: number; to: number; insert: string; select: [number, number] } {
  const size = sign.length;
  const words = text.slice(from, to);
  const around = (start: number, end: number) =>
    text.slice(start - size, start) === sign &&
    text.slice(end, end + size) === sign &&
    // One asterisk of the two that make bold is not an italic's.
    (size === 2 || (/\*+$/.exec(text.slice(0, start))?.[0].length ?? 0) % 2 === 1);
  if (around(from, to))
    return { from: from - size, to: to + size, insert: words, select: [from - size, to - size] };
  return { from, to, insert: `${sign}${words}${sign}`, select: [from + size, to + size] };
}
