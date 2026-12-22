import { APP_NAME_MAX } from "../schemas/app-path";
import { APP_TITLE_MAX } from "../schemas/apps";
import { tagsOf, textElements } from "./markup";

// An app of one page (ADR-028): an HTML file a Bot wrote, published as it stands. What the app is
// comes from an optional `novogent-app` block in the page, else from the file's name and its title;
// the files the page names beside itself are published with it.

/** The stylesheet a publish compiles for the page's Tailwind classes and icons; only such an app has it. */
export const PAGE_STYLES = "novogent-page.css";

/** The page's own room and ground where it opens as a screen; the page's own rules win over it. */
export const PAGE_BASE =
  "body{box-sizing:border-box;margin:0;min-height:100dvh;padding:20px;}" +
  'body[data-surface="bleed"],body:has(>[data-surface="bleed"]){padding:0;}';

const BLOCK_ID = /\bid\s*=\s*["']?novogent-app\b/i;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

const titleIn = (page: string): string =>
  (textElements(page, "title").find(() => true)?.text ?? "")
    .replace(/&(amp|lt|gt|quot|#39);/g, (_all, name: string) => ENTITIES[name] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, APP_TITLE_MAX)
    .trim();

/** An app's name from its file's: `bots/ada/Aylık satış.html` is `aylik-satis`, an index its folder's. */
function nameFrom(path: string): string {
  const parts = path.split("/");
  const file = (parts.pop() ?? "").replace(/\.html?$/i, "");
  return (/^index$/i.test(file) ? (parts.pop() ?? "") : file)
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[-0-9]+/, "")
    .slice(0, APP_NAME_MAX)
    .replace(/-+$/, "");
}

/**
 * What the page says it is, for the manifest's own schema to check: `null` for a block that is not
 * a JSON object. `derived` tells that the name is the file's, not one the page chose.
 */
export function pageManifest(
  page: string,
  path: string,
): { manifest: Record<string, unknown>; derived: boolean } | null {
  let said: unknown = {};
  const block = textElements(page, "script").find(({ tag }) => BLOCK_ID.test(tag));
  if (block) {
    try {
      said = JSON.parse(block.text);
    } catch {
      return null;
    }
  }
  if (typeof said !== "object" || said === null || Array.isArray(said)) return null;
  const name = nameFrom(path);
  return {
    manifest: { name, title: titleIn(page) || name, ...said },
    derived: !Object.hasOwn(said, "name"),
  };
}

/** Tags whose address is one to go to, not a file the page needs. */
const LINKS: ReadonlySet<string> = new Set(["a", "area", "base"]);

/** Every address the page's markup, its styles and its plain `fetch` and `import` calls name. */
function addresses(page: string): string[] {
  const found: string[] = [];
  for (const tag of tagsOf(page, LINKS)) {
    for (const match of tag.matchAll(/\s(?:src|href|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
      found.push(match[1] ?? match[2] ?? "");
    for (const match of tag.matchAll(/\ssrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
      for (const one of (match[1] ?? match[2] ?? "").split(/,\s+/))
        found.push(one.trim().split(/\s+/)[0] ?? "");
  }
  for (const match of page.matchAll(/\burl\(\s*["']?([^"')\s]+)/gi)) found.push(match[1] ?? "");
  for (const match of page.matchAll(/\b(?:fetch|import)\s*(?:\(\s*)?["']([^"']+)["']/g))
    found.push(match[1] ?? "");
  for (const match of page.matchAll(/\bfrom\s+["']((?:https?:|\.)[^"']+)["']/g))
    found.push(match[1] ?? "");
  return [...new Set(found.map((one) => one.trim()).filter(Boolean))];
}

const OUTSIDE = /^(?:https?:)?\/\//i;

/** The files beside the page it names, by their path from its folder, as far as they lie under it. */
export function besideFiles(page: string): string[] {
  const files = addresses(page).flatMap((address) => {
    if (OUTSIDE.test(address) || /^(?:[a-z][a-z0-9+.-]*:|[/#])/i.test(address)) return [];
    try {
      const path = decodeURIComponent(address.split(/[?#]/, 1)[0] ?? "").replace(/^(?:\.\/)+/, "");
      return path && !path.split("/").includes("..") ? [path] : [];
    } catch {
      return [];
    }
  });
  return [...new Set(files)];
}

/** The addresses the page names that will not load where it is published, in words a Bot acts on. */
export function pageProblems(
  page: string,
  files: ReadonlySet<string>,
  network: readonly string[],
): string[] {
  const origins = new Set<string>();
  const lost: string[] = [];
  for (const address of addresses(page)) {
    if (OUTSIDE.test(address)) {
      try {
        const { origin } = new URL(address.startsWith("//") ? `https:${address}` : address);
        if (!network.includes(origin)) origins.add(origin);
      } catch {
        lost.push(address);
      }
    } else if (/^(?:\/|file:)|(?:^|\/)\.\.(?:\/|$)/i.test(address)) lost.push(address);
  }
  lost.push(...besideFiles(page).filter((path) => !files.has(path)));
  return [
    ...(origins.size > 0
      ? [
          `It loads from ${[...origins].slice(0, 5).join(", ")}, which the app may not reach. Add each to "network" in the page's novogent-app block, or leave it out.`,
        ]
      : []),
    ...(lost.length > 0
      ? [
          `It names ${lost.slice(0, 3).join(", ")}, which is not a file beside the page. Put the file in the page's folder and name it by its path from there.`,
        ]
      : []),
  ];
}
