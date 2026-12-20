import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { FRAME_COLORS, fontStack, PAGE_FONTS } from "@novogent/tokens/page";
import { compile } from "tailwindcss";

// The stylesheet of a page a Bot wrote (ADR-025): the Tailwind classes and the icons it names, and
// nothing else. The server compiles it, so a phone runs no compiler and a page waits on no CDN; the
// page's file or template stays as the Bot wrote it.

const installed = createRequire(import.meta.url);

const sheets = new Map<string, string>();
function sheet(id: string): string {
  let css = sheets.get(id);
  if (css === undefined) {
    css = readFileSync(installed.resolve(id), "utf8");
    sheets.set(id, css);
  }
  return css;
}

/** Names Bots write from habit, each another name of a frame colour. */
const ALIASES = {
  muted: "--fill",
  primary: "--accent",
  "primary-foreground": "--accent-foreground",
  destructive: "--danger",
} as const;

const THEME = [
  ...Object.keys(FRAME_COLORS).map((name) => `--color-${name.slice(2)}:var(${name});`),
  ...Object.entries(ALIASES).map(([name, of]) => `--color-${name}:var(${of});`),
  ...PAGE_FONTS.map((font) => `--font-${font.role}:${fontStack(font)};`),
].join("");

// No cascade layers: any unlayered rule of the page would beat a layered one, so a page's own
// `*{margin:0;padding:0}` would undo every spacing class. `dark:` follows the chat's theme, which
// the frame writes on the root, not the device's.
const INPUT = `@import "tailwindcss/theme.css";
@import "tailwindcss/preflight.css";
*,::before,::after{border-color:var(--border);}
@import "tailwindcss/utilities.css";
@custom-variant dark (&:where([data-scheme="dark"], [data-scheme="dark"] *));
@theme inline {${THEME}}`;

const compiler = () =>
  compile(INPUT, {
    base: "/",
    loadStylesheet: async (id, base) => ({ path: id, base, content: sheet(id) }),
  });

const STYLE_TEXT = /<style[^>]*>([\s\S]*?)<\/style>/gi;
const CLASS_NAMES = /\bclass(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;

/** The class names a page's own styles define, which stay the page's. */
function ownClasses(page: string): Set<string> {
  const own = new Set<string>();
  for (const [, css = ""] of page.matchAll(STYLE_TEXT))
    for (const [, name] of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) if (name) own.add(name);
  return own;
}

/**
 * The Tailwind rules `page` uses, with Tailwind's reset; "" for a page that uses none, so one
 * styled by hand keeps the browser's headings and lists. A class the page defines is not Tailwind's,
 * and a lone word (`table`, `hidden`) does not make a page a Tailwind page.
 */
async function utilities(page: string): Promise<string> {
  const own = ownClasses(page);
  const named = [...page.matchAll(CLASS_NAMES)]
    .flatMap((match) => (match[1] ?? match[2] ?? match[3] ?? "").split(/\s+/))
    .filter((name) => name && !own.has(name));
  const telling = named.filter((name) => /[-:[]/.test(name));
  if (telling.length === 0) return "";
  const { build } = await compiler();
  const none = build([]);
  if (build(telling) === none) return "";
  // Classes a script puts on an element stand anywhere in the page, in quotes.
  const words = page.split(/[\s"'`<>]+/).filter((word) => word.length <= 200 && !own.has(word));
  return build([...new Set([...named, ...words])]);
}

interface IconSet {
  icons: Record<string, { body: string }>;
  aliases?: Record<string, { parent: string }>;
}
let icons: IconSet | null = null;

/** An icon's drawing, by its name in the Lucide set or a name it had before; null when none has it. */
function iconBody(name: string): string | null {
  icons ??= JSON.parse(sheet("@iconify-json/lucide/icons.json")) as IconSet;
  const own = Object.hasOwn(icons.icons, name) ? icons.icons[name] : undefined;
  if (own) return own.body;
  const parent = Object.hasOwn(icons.aliases ?? {}, name) ? icons.aliases?.[name]?.parent : null;
  return parent ? iconBody(parent) : null;
}

/** A Lucide icon as an SVG `data:` address a screen masks with its ink; null for a name Lucide lacks. */
export function iconMask(name: string): string | null {
  const body = iconBody(name);
  if (!body) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}`;
}

const ICON =
  "[data-icon]{display:inline-block;flex:none;width:1.25em;height:1.25em;vertical-align:-0.2em;" +
  "background-color:currentColor;-webkit-mask:var(--icon) center/contain no-repeat;" +
  "mask:var(--icon) center/contain no-repeat;}";

/**
 * The icons `page` can draw as `data-icon="truck"`: each name it, or `words` (what its data may
 * hold), writes in quotes. A name only the data of one reply holds is not seen here.
 */
function iconRules(page: string, words: string): string {
  if (!page.includes("data-icon")) return "";
  const names = new Set(
    [...`${page} ${words}`.matchAll(/["'`]([a-z][a-z0-9-]{0,48})(?=["'`])/g)].map(
      (each) => each[1],
    ),
  );
  const rules = [...names].flatMap((name) => {
    const mask = name ? iconMask(name) : null;
    return mask ? [`[data-icon="${name}"]{--icon:url("${mask}");}`] : [];
  });
  return ICON + rules.join("");
}

/** The version of a page a file holds: the same text is the same version. */
export const pageVersion = (text: string): string =>
  createHash("sha256").update(text).digest("hex").slice(0, 16);

/** The stylesheets of the pages drawn last, by what they were compiled from. */
const compiled = new Map<string, Promise<string>>();
const KEPT = 100;

/**
 * The stylesheet a page draws with beside its own: its icons, then its Tailwind classes, so a class
 * sizes and colours an icon. `words` is text that may name more icons, as a view's schema and
 * sample do.
 */
export function pageStyles(page: string, words = ""): Promise<string> {
  const key = createHash("sha256").update(page).update("\0").update(words).digest("base64");
  const known = compiled.get(key);
  if (known) {
    compiled.delete(key);
    compiled.set(key, known);
    return known;
  }
  const css = (async () => {
    try {
      return iconRules(page, words) + (await utilities(page));
    } catch (error) {
      // The page's own styles still draw it; a page never fails on its classes.
      // @allow-console
      console.error("[pages] a page's classes did not compile", error);
      return "";
    }
  })();
  compiled.set(key, css);
  const oldest = compiled.size > KEPT ? compiled.keys().next().value : undefined;
  if (oldest !== undefined) compiled.delete(oldest);
  return css;
}

/**
 * The stylesheet a version of a view draws with. An icon may come from the data, so the schema, which
 * names its choices, and the sample, which holds one of each, name icons too.
 */
export const viewStyles = (view: { template: string; schema: unknown; sample: unknown }) =>
  pageStyles(view.template, JSON.stringify([view.schema, view.sample]));
