import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { isSourceLanguage } from "@novogent/i18n/languages";
import type { z } from "zod";

import {
  viewManifestSchema,
  type TemplateLanguage,
  type ViewManifest,
} from "../schemas/template-format";

// Reading a template's folder: its JSON with the texts of one language in place, and its other
// files as text. A draft is read the same way, with its texts written out already.

/** One text file of a template, by its path under the part of the folder it belongs to. */
export interface TemplateFile {
  path: string;
  content: string;
}

/** A ready view: its manifest and its page in one language. */
export interface ReadyView {
  manifest: ViewManifest;
  page: string;
}

/** Everything wrong with a template's folder, each as a line a Bot can act on. */
export class TemplateBroken extends Error {
  override name = "TemplateBroken";
  constructor(readonly problems: readonly string[]) {
    super(problems.join("\n"));
  }
}

const FILES_MAX = 400;
const BYTES_MAX = 4 * 1024 * 1024;
const utf8 = new TextDecoder("utf-8", { fatal: true });

/** Every file under `folder`, by path, as text; none for a folder that is not there. */
export function filesUnder(folder: string): TemplateFile[] {
  if (!existsSync(folder)) return [];
  const found: TemplateFile[] = [];
  let bytes = 0;
  const walk = (at: string) => {
    for (const entry of readdirSync(join(folder, at), { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const path = at ? `${at}/${entry.name}` : entry.name;
      // A link could bring in a file from outside the folder.
      if (entry.name.startsWith(".") || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        walk(path);
        continue;
      }
      bytes += statSync(join(folder, path)).size;
      if (found.length >= FILES_MAX || bytes > BYTES_MAX)
        throw new TemplateBroken([`${folder} holds more than ${FILES_MAX} files or 4 MB`]);
      try {
        found.push({ path, content: utf8.decode(readFileSync(join(folder, path))) });
      } catch {
        throw new TemplateBroken([`${path} is not a text file`]);
      }
    }
  };
  walk("");
  return found;
}

/** A file's text, or null when it is not there. */
export const textAt = (folder: string, path: string): string | null =>
  existsSync(join(folder, path)) ? readFileSync(join(folder, path), "utf8") : null;

/** A JSON file's value; what keeps it from being read is a {@link TemplateBroken}. */
export function jsonAt(folder: string, path: string): unknown {
  const text = textAt(folder, path);
  if (text === null) throw new TemplateBroken([`${path} is missing`]);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new TemplateBroken([
      `${path} is not JSON: ${error instanceof Error ? error.message : String(error)}`,
    ]);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The folder's texts in `language`, by dotted key; one a translated language lacks is English. */
export function textsOf(folder: string, language: TemplateLanguage): Map<string, string> {
  const texts = new Map<string, string>();
  const walk = (value: unknown, path: string) => {
    if (typeof value === "string") texts.set(path, value);
    else if (isObject(value))
      for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
  };
  if (!isSourceLanguage(language)) walk(jsonAt(folder, "locales/en.json"), "");
  const own = `locales/${language}.json`;
  if (isSourceLanguage(language) || textAt(folder, own) !== null) walk(jsonAt(folder, own), "");
  return texts;
}

const TEXT = /^t:([\w.-]+)$/;

/** `value` with every `t:key` as its text; a key without one is added to `missing`. */
export function filled(
  value: unknown,
  texts: ReadonlyMap<string, string>,
  missing: Set<string>,
): unknown {
  if (typeof value === "string") {
    const key = TEXT.exec(value)?.[1];
    if (key === undefined) return value;
    const text = texts.get(key);
    if (text === undefined) missing.add(key);
    return text ?? value;
  }
  if (Array.isArray(value)) return value.map((inner) => filled(inner, texts, missing));
  if (isObject(value))
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, filled(inner, texts, missing)]),
    );
  return value;
}

/** A page with each `{{key}}` as the folder's text, safe inside HTML and a script's string alike. */
export function filledPage(
  page: string,
  texts: ReadonlyMap<string, string>,
  missing: Set<string>,
): string {
  return page.replace(/\{\{([\w.-]+)\}\}/g, (whole, key: string) => {
    const text = texts.get(key);
    if (text === undefined) missing.add(key);
    return (text ?? whole).replace(/[&<>"'`\\$]/g, (char) => `&#${char.charCodeAt(0)};`);
  });
}

/** `value` as `schema` reads it, or every place it does not fit, named after `file`. */
export function parsed<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  file: string,
): z.output<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new TemplateBroken(
    result.error.issues.map(
      (issue) => `${file}: ${issue.path.map(String).join(".") || "the file"}: ${issue.message}`,
    ),
  );
}

/** A JSON file of the folder as `schema` reads it, with each `t:key` in it as its text. */
export function manifestOf<Schema extends z.ZodType>(
  folder: string,
  file: string,
  schema: Schema,
  texts: ReadonlyMap<string, string>,
): z.output<Schema> {
  const missing = new Set<string>();
  const value = filled(jsonAt(folder, file), texts, missing);
  if (missing.size > 0)
    throw new TemplateBroken(
      [...missing].map((key) => `${file}: the text ${key} is in no locale file`),
    );
  return parsed(schema, value, file);
}

/** A view's folder as a ready view; `texts` fill its manifest and its page. */
export function readView(folder: string, texts: ReadonlyMap<string, string>): ReadyView {
  const manifest = manifestOf(folder, "view.json", viewManifestSchema, texts);
  const missing = new Set<string>();
  const page = filledPage(textAt(folder, "page.html") ?? "", texts, missing);
  if (!page.trim()) throw new TemplateBroken([`views/${manifest.id}/page.html is missing`]);
  if (missing.size > 0)
    throw new TemplateBroken(
      [...missing].map((key) => `views/${manifest.id}/page.html: the text ${key} is missing`),
    );
  return { manifest, page };
}

/** The files of each skill folder, by the folder's name, with paths inside it. */
export function skillFiles(files: readonly TemplateFile[]): Map<string, TemplateFile[]> {
  const skills = new Map<string, TemplateFile[]>();
  for (const { path, content } of files) {
    const cut = path.indexOf("/");
    if (cut < 0) continue;
    const name = path.slice(0, cut);
    skills.set(name, [...(skills.get(name) ?? []), { path: path.slice(cut + 1), content }]);
  }
  return skills;
}
