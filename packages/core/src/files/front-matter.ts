/** A Markdown file's front matter: the YAML block between `---` lines at its very start. */
export interface FrontMatter {
  /**
   * Its lines as names and values when each is one `name: value`; null when it holds more than a
   * reader can lay out as a list of facts (a list, nesting, a line of another shape).
   */
  fields: { name: string; value: string }[] | null;
  /** The block as written, without its fences. */
  yaml: string;
}

const BLOCK = /^﻿?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
// A name, then a colon that ends the line or a space after it, so "https://..." is not a name.
const FIELD = /^([A-Za-z_][\w-]*)[ \t]*:(?:[ \t]+(.*))?$/;

/** A one-line YAML value as written, without the quotes around it. */
export function unquoteYaml(value: string): string {
  const trimmed = value.trim();
  const quote = trimmed[0];
  return trimmed.length > 1 && (quote === '"' || quote === "'") && trimmed.endsWith(quote)
    ? trimmed.slice(1, -1)
    : trimmed;
}

/**
 * Splits a Markdown file into its front matter and the body after it. Without one at its start the
 * whole text is the body, so a reader never draws the block as a rule and a heading.
 */
export function splitFrontMatter(source: string): { front: FrontMatter | null; body: string } {
  const block = BLOCK.exec(source);
  if (!block) return { front: null, body: source };
  const yaml = block[1] ?? "";
  const lines = yaml.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#"));
  const matched = lines.map((line) => FIELD.exec(line));
  const fields = matched.every((match) => match !== null)
    ? matched.map((match) => ({ name: match[1] ?? "", value: unquoteYaml(match[2] ?? "") }))
    : null;
  return { front: { fields, yaml }, body: source.slice(block[0].length) };
}
