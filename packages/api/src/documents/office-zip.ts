import { posix } from "node:path";

import { unzipSync } from "fflate";

// A PowerPoint or Word file is a zip of XML. Its words and parts are read without drawing it. The
// file may come from anywhere, so what is unpacked is counted before it is, and no pattern here reads
// past the next `<`: one that did would search a hostile part from every tag to its end.

const PART_BYTES = 20 * 1024 * 1024;
const TOTAL_BYTES = 80 * 1024 * 1024;
const PARTS = 5_000;
/** The slides' XML and the lines read from them, far above a real deck's. */
const SLIDE_TEXT = 16 * 1024 * 1024;
const SLIDE_LINES = 20_000;

export interface OfficeParts {
  names: ReadonlySet<string>;
  text: (name: string) => string | null;
}

/** The XML parts of an Office file, and the names of all of them; null when it is not one. */
export function officeParts(bytes: Uint8Array): OfficeParts | null {
  const names = new Set<string>();
  let total = 0;
  try {
    const files = unzipSync(bytes, {
      filter: ({ name, size, originalSize }) => {
        names.add(name);
        if (names.size > PARTS) throw new Error("too many parts");
        // A part that is not packed is copied at `size`, whatever size it claims to have.
        const taken = Math.max(size, originalSize);
        if (!/\.(?:xml|rels)$/.test(name) || taken > PART_BYTES) return false;
        total += taken;
        if (total > TOTAL_BYTES) throw new Error("too large");
        return true;
      },
    });
    const decoder = new TextDecoder();
    return {
      names,
      text: (name) => {
        const part = files[name];
        return part ? decoder.decode(part) : null;
      },
    };
  } catch {
    return null;
  }
}

const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
const unescape = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex, dec, name) => {
    if (name) return NAMED[String(name)] ?? whole;
    const code = hex ? Number.parseInt(String(hex), 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

const attribute = (tag: string, name: string): string | null => {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return found ? unescape(found[1] ?? found[2] ?? "") : null;
};

interface Relation {
  id: string;
  type: string;
  target: string;
  external: boolean;
}

/** What a part refers to, each target as a name in the zip. */
function relations(parts: OfficeParts, part: string): Relation[] {
  const folder = posix.dirname(part);
  const text = parts.text(`${folder}/_rels/${posix.basename(part)}.rels`) ?? "";
  return [...text.matchAll(/<Relationship\s[^<>]*>/g)].flatMap(([tag]) => {
    const id = attribute(tag, "Id");
    const target = attribute(tag, "Target");
    if (!id || target === null) return [];
    const external = attribute(tag, "TargetMode") === "External";
    return {
      id,
      type: attribute(tag, "Type") ?? "",
      target: external
        ? target
        : target.startsWith("/")
          ? target.slice(1)
          : posix.normalize(posix.join(folder, target)),
      external,
    };
  });
}

/** The slides of a PowerPoint file, in the order they are shown; each once, however often it is named. */
function slideNames(parts: OfficeParts): string[] {
  const main = "ppt/presentation.xml";
  const targets = new Map(relations(parts, main).map(({ id, target }) => [id, target]));
  const named = [...(parts.text(main) ?? "").matchAll(/<p:sldId\s[^<>]*>/g)].flatMap(([tag]) => {
    const target = targets.get(attribute(tag, "r:id") ?? "");
    return target && parts.names.has(target) ? [target] : [];
  });
  return [...new Set(named)];
}

/**
 * The lines of each slide of a `.pptx`, or null for a file that is not one. What stands behind more
 * text than a deck holds is left out.
 */
export function slideWords(bytes: Uint8Array, most: number): string[][] | null {
  const parts = officeParts(bytes);
  const names = parts ? slideNames(parts) : [];
  if (!parts || names.length === 0) return null;
  let text = SLIDE_TEXT;
  let lines = SLIDE_LINES;
  return names.slice(0, most).map((name) => {
    const slide = (parts.text(name) ?? "").slice(0, text);
    text -= slide.length;
    const read = slide.split("</a:p>", lines).flatMap((paragraph) => {
      const line = [...paragraph.matchAll(/<a:t(?:\s[^<>]*)?>([^<]*)<\/a:t>|<a:br\b/g)]
        .map(([, words]) => (words === undefined ? " " : unescape(words)))
        .join("")
        .trim();
      return line ? [line] : [];
    });
    lines -= read.length;
    return read;
  });
}

/**
 * The pictures an Office file names and does not hold: left out of it, or on an address outside,
 * which stay empty for whoever opens it. `page` is the slide, and null in a Word document.
 */
export function missingPictures(bytes: Uint8Array): { page: number | null; target: string }[] {
  const parts = officeParts(bytes);
  if (!parts) return [];
  const slides = slideNames(parts);
  const pages: [string, number | null][] =
    slides.length > 0
      ? slides.map((name, index) => [name, index + 1])
      : [["word/document.xml", null]];
  return pages.flatMap(([name, page]) =>
    relations(parts, name)
      .filter(({ type, external, target }) =>
        type.endsWith("/image") ? external || !parts.names.has(target) : false,
      )
      .map(({ target }) => ({ page, target })),
  );
}
