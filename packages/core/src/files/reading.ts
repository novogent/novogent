import { extensionOf } from "@novogent/api/schemas/file-kinds";

// Extensions the highlighter knows under another language's name; every other one is its own alias.
const CODE_LANGUAGE: Record<string, string> = {
  geojson: "json",
  jsonl: "json",
  kml: "xml",
  gpx: "xml",
};

/** The highlighter's name for the language of a code file. */
export function codeLanguage(name: string): string {
  const ext = extensionOf(name);
  return CODE_LANGUAGE[ext] ?? ext;
}

/** JSON laid out for reading; text that does not parse, or is too long to lay out, as written. */
export function prettyJson(text: string): string {
  if (text.length > 2 * 1024 * 1024) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
