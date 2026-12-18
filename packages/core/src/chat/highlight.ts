import type { createLowlight } from "lowlight";

/**
 * The colour role of a run of code in a reply. Clients draw each from its code token; `plain` and
 * the rest keep the text colour, so nothing a Bot writes becomes markup.
 */
export type CodeTokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "number"
  | "name"
  | "type"
  | "comment"
  | "added"
  | "removed";

export interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

/** Longer code is shown as plain text: highlighting it would stall a phone. */
export const HIGHLIGHT_MAX_CHARS = 20_000;

// highlight.js scope names (its `hljs-` classes) by Novogent's roles; unnamed scopes inherit.
const KINDS: Record<string, CodeTokenKind> = {
  keyword: "keyword",
  "selector-tag": "keyword",
  doctag: "keyword",
  "template-tag": "keyword",
  string: "string",
  regexp: "string",
  char: "string",
  link: "string",
  number: "number",
  literal: "number",
  symbol: "number",
  bullet: "number",
  title: "name",
  section: "name",
  name: "name",
  "selector-id": "name",
  type: "type",
  built_in: "type",
  class_: "type",
  "selector-class": "type",
  comment: "comment",
  quote: "comment",
  meta: "comment",
  addition: "added",
  deletion: "removed",
};

type Highlighter = ReturnType<typeof createLowlight>;
type Node = ReturnType<Highlighter["highlight"]>["children"][number];
type Element = Extract<Node, { type: "element" }>;

let loading: Promise<Highlighter> | null = null;

// Loaded on the first code block, so a chat without code never downloads the grammars.
const highlighter = () =>
  (loading ??= import("lowlight").then(({ common, createLowlight }) => createLowlight(common)));

function kindOf(node: Element, inherited: CodeTokenKind): CodeTokenKind {
  const names = node.properties.className;
  if (!Array.isArray(names)) return inherited;
  for (const name of names) {
    const scope = String(name).replace(/^hljs-/, "");
    const kind = KINDS[scope];
    if (kind) return kind;
  }
  return inherited;
}

function collect(nodes: readonly Node[], kind: CodeTokenKind, out: CodeToken[]): void {
  for (const node of nodes) {
    if (node.type === "text") {
      const last = out.at(-1);
      if (last && last.kind === kind) last.text += node.value;
      else out.push({ text: node.value, kind });
    } else if (node.type === "element") {
      collect(node.children, kindOf(node, kind), out);
    }
  }
}

/**
 * Code as coloured runs for a fenced block in a reply, or null when the block names no language
 * Novogent knows (a guessed language colours wrongly) or is too long.
 */
export async function highlightCode(lang: string, code: string): Promise<CodeToken[] | null> {
  const name = lang.trim().toLowerCase();
  if (!name || code.length > HIGHLIGHT_MAX_CHARS) return null;
  const lowlight = await highlighter();
  if (!lowlight.registered(name)) return null;
  const out: CodeToken[] = [];
  collect(lowlight.highlight(name, code).children, "plain", out);
  return out;
}
