// A reply's or a report's Markdown holds more than Hermes's writer of Word files takes: it refuses a
// text over one web picture or one source nobody listed. This rewrites what the writer does not
// take into what it does, so a person's document is written, and counts what a document cannot hold.

export interface LeftOut {
  pictures: number;
  /** Diagrams, views, live pages and cards that only the app draws. */
  drawings: number;
}

/** Puts a picture beside the document and returns its name there; null for one it cannot have. */
type PlacePicture = (target: string) => Promise<string | null>;

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w-]*)/;
const DRAWN = new Set(["mermaid", "view"]);
const SOURCES_HEAD = /^(?:#{1,6}\s+)?(?:sources|references)\s*:?\s*$/i;
const SOURCE = /^\s*(?:\[\^?(\d+)\]:?|(\d+)[.)])\s+<?https?:\/\/[^\s>]+>?\s*(?:[—–-]\s*.*)?$/;
const NOTE = /^ {0,3}\[\^([^\]]+)\]:\s*(.*)$/;
const REFERENCE = /^ {0,3}\[(?!\^|\d+\])([^\]]+)\]:\s+<?([^\s>]+)>?(?:\s+["'(].*)?\s*$/;
const WIDGET = /^::(\w+)\{(.*)\}\s*$/;
const TARGET = String.raw`\(\s*(?:<([^<>]+)>|((?:[^()<>\s]|\([^()\s]*\))+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)`;
const LINKED_PICTURE = new RegExp(String.raw`\[!\[([^\]]*)\]${TARGET}\]${TARGET}`, "g");
const PICTURE = new RegExp(String.raw`!\[([^\]]*)\]${TARGET}`, "g");
/** A link whose words hold inline code, which is cut out before the links of a line are read. */
const CODE_LINK = new RegExp(String.raw`(?<!!)\[([^\[\]]*\`[^\[\]]*)\]${TARGET}`, "g");
const LINK = new RegExp(String.raw`(?<!!)\[([^\[\]]*)\]${TARGET}`, "g");
/** What would read as a broken link or picture to the writer, beside the whole ones it passes. */
const BROKEN = new RegExp(
  String.raw`(!?\[[^\[\]]*\]${TARGET})|!?\[[^\[\]]+\](?=\(|\[(?!\^?\d+\])|:\s*https?:\/\/)`,
  "g",
);

/** YAML before the text; its first line names a value, where a text between two rules does not. */
const FRONT_MATTER =
  /^\uFEFF?---[ \t]*\r?\n(?=[A-Za-z_][\w-]*[ \t]*:(?:[ \t]|\r?\n))[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

const isWeb = (target: string) => /^https?:\/\//i.test(target);

/** A picture's path as the folder has it; one that is not well encoded is taken as written. */
function pathOf(target: string): string {
  try {
    return decodeURIComponent(target);
  } catch {
    return target;
  }
}

/** The ids the text's own list of sources names, which its citations may point to. */
function listedSources(lines: readonly string[]): Set<string> {
  const ids = new Set<string>();
  let inside = false;
  for (const [index, line] of lines.entries()) {
    const found = SOURCE.exec(line);
    if (SOURCES_HEAD.test(line.trim()))
      inside = SOURCE.test(lines.slice(index + 1).find((next) => next.trim()) ?? "");
    else if (found && (inside || line.trimStart().startsWith("[^")))
      ids.add(found[1] ?? found[2] ?? "");
  }
  return ids;
}

/** A card of figures as a line of the document; null for one whose figures only the app reads. */
function widgetLine(fields: string): string | null {
  const values = new Map(
    [...fields.matchAll(/(\w+)="([^"]*)"/g)].map(([, key = "", value = ""]) => [key, value]),
  );
  const label = values.get("label");
  const value = values.get("items") ?? values.get("value");
  if (!label || !value) return null;
  const target = values.get("target");
  const words = [value, target ? `/ ${target}` : "", values.get("unit") ?? ""].filter(Boolean);
  const change = values.get("delta");
  return `- **${label}:** ${words.join(" ")}${change ? ` (${change})` : ""}`;
}

/** Runs `change` on the parts of a line outside inline code. */
async function outsideCode(
  line: string,
  change: (part: string) => Promise<string>,
): Promise<string> {
  let out = "";
  let from = 0;
  for (const code of line.matchAll(/(`+)(?!`).+?(?<!`)\1(?!`)/g)) {
    out += (await change(line.slice(from, code.index))) + code[0];
    from = code.index + code[0].length;
  }
  return out + (await change(line.slice(from)));
}

async function replaceEach(
  text: string,
  pattern: RegExp,
  make: (...groups: string[]) => Promise<string>,
): Promise<string> {
  let out = "";
  let from = 0;
  for (const found of text.matchAll(pattern)) {
    out += text.slice(from, found.index) + (await make(...found.map((group) => group ?? "")));
    from = found.index + found[0].length;
  }
  return out + text.slice(from);
}

/**
 * The text as Hermes's writer takes it, under `title` when it has no heading of its own to start
 * with. A link keeps its address, a picture from the web becomes a link to it, and a citation of a
 * source nobody listed stays as plain words.
 */
export async function documentText(
  markdown: string,
  title: string,
  place: PlacePicture,
): Promise<{ text: string; leftOut: LeftOut }> {
  const leftOut: LeftOut = { pictures: 0, drawings: 0 };
  const lines = markdown.replace(FRONT_MATTER, "").split(/\r?\n/);
  const sources = listedSources(lines);
  const references = new Map<string, string>();
  for (const line of lines) {
    const found = SOURCE.test(line) ? null : REFERENCE.exec(line);
    if (found?.[1] && found[2]) references.set(found[1].toLowerCase(), found[2]);
  }

  const picture = async (alt: string, target: string): Promise<string> => {
    if (isWeb(target)) return `[${alt || target}](${target})`;
    const copy = await place(pathOf(target));
    if (copy) return `![${alt}](${copy})`;
    leftOut.pictures += 1;
    return alt;
  };
  const link = (label: string, target: string): string => {
    if (isWeb(target)) return label.trim() ? `[${label}](${target})` : `<${target}>`;
    const address = /^(?:mailto|tel):(.+)$/i.exec(target)?.[1];
    if (!address || label.includes(address)) return label || (address ?? "");
    return label ? `${label} (${address})` : address;
  };
  const inline = async (part: string): Promise<string> => {
    let text = part
      .replace(/\\([*_~#>[\]()!+.-])/g, "`$1`")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<a\s[^>]*?href=["']([^"']*)["'][^>]*>([^<]*)<\/a>/gi, "[$2]($1)")
      .replace(/<img\s[^>]*?alt=["']([^"']*)["'][^>]*>/gi, "$1")
      .replace(/<\/?(?:a|img|details)(?:\s[^>]*)?>/gi, "")
      .replace(/<summary>(.*?)<\/summary>/gi, "**$1**")
      .replace(/~~(.+?)~~/g, "$1")
      .replace(/(!?)\[([^[\]]+)\]\[([^[\]]*)\]/g, (whole, mark, label, ref) => {
        const target = references.get(String(ref || label).toLowerCase());
        return target ? `${mark}[${label}](${target})` : whole;
      });
    text = await replaceEach(text, LINKED_PICTURE, async (_, alt = "", a, b, c, d) =>
      link(alt || c || d || "", c || d || a || b || ""),
    );
    text = await replaceEach(text, PICTURE, async (_, alt = "", a, b) =>
      picture(alt, a || b || ""),
    );
    text = await replaceEach(text, LINK, async (_, label = "", a, b) => link(label, a || b || ""));
    return text
      .replace(/!?\[(?:\^([^[\]]+)|(\d+))\](?!\()/g, (whole, named, numbered) => {
        const id = String(named ?? numbered);
        return sources.has(id) ? whole : `\`[${id}]\``;
      })
      .replace(BROKEN, (whole, sound) => (sound ? whole : `\`${whole}\``));
  };

  const prose = (line: string) =>
    outsideCode(
      line.replace(CODE_LINK, (_, label: string, a?: string, b?: string) =>
        link(label.replaceAll("`", ""), a ?? b ?? ""),
      ),
      inline,
    );

  const out: string[] = [];
  const listed = new Set<string>();
  let fence: { mark: string; drawn: boolean } | null = null;
  for (const line of lines) {
    const mark = FENCE.exec(line);
    if (fence) {
      const closes = mark?.[1]?.startsWith(fence.mark) && !mark[2];
      if (!fence.drawn) out.push(line);
      if (closes) fence = null;
      continue;
    }
    if (mark?.[1]) {
      fence = { mark: mark[1], drawn: DRAWN.has(mark[2]?.toLowerCase() ?? "") };
      if (fence.drawn) leftOut.drawings += 1;
      else out.push(line);
      continue;
    }
    const source = SOURCE.exec(line);
    if (source?.[1] && (!sources.has(source[1]) || listed.has(source[1]))) {
      // An address with a number, outside the list the writer reads or in it twice.
      out.push("", line.replace(/^\s*\[\^?(\d+)\]:?/, "`[$1]`"), "");
      continue;
    }
    if (source) {
      listed.add(source[1] ?? "");
      out.push(line);
      continue;
    }
    if (REFERENCE.test(line) || /^>\s*\[!\w+\]\s*$/.test(line)) continue;
    const widget = WIDGET.exec(line);
    if (widget) {
      const words = widgetLine(widget[2] ?? "");
      if (words) out.push(words);
      else leftOut.drawings += 1;
      continue;
    }
    const note = NOTE.exec(line);
    if (note) out.push("", `\`[${note[1]}]\` ${await prose(note[2] ?? "")}`, "");
    else out.push(await prose(line));
  }
  const text = out.join("\n").trim();
  const headed = /^#{1,2}\s/.test(text);
  const heading = headed ? "" : `# ${await outsideCode(title.replace(/\s+/g, " "), inline)}\n\n`;
  return { text: `${heading}${text}\n`, leftOut };
}
