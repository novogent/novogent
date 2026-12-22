import { open } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";

import { isPictureName, MAX_IMAGE_BYTES, pictureType } from "./files";

// A page a Bot wrote is drawn in a frame with an opaque origin and no address on the server (ADR-025),
// so a picture the page names next to itself could not load. The server puts those pictures into
// the page as `data:` addresses as it reads the page; pictures from the web stay as named. The page's
// own script reads what is put in and may send it out, so a page gets only what lies in its folder.

/**
 * The most picture bytes one page takes in, a picture it shows twice counted twice; a use past it
 * keeps its name and does not show.
 */
const MAX_PAGE_PICTURE_BYTES = 10 * 1024 * 1024;
/** The most pictures one page takes in. */
const MAX_PAGE_PICTURES = 200;

// Where a page names a picture: a `src`, `srcset` or `poster` attribute, quoted or not, and CSS
// `url()`, whose bare name holds no `(`, so a page of unclosed ones is still read once. A name a
// script puts together while the page runs is not seen.
const ATTRIBUTE = /(\b(?:src|srcset|poster)\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi;
const CSS_URL = /(\burl\(\s*)("[^"]*"|'[^']*'|[^\s"'()]+)(\s*\))/gi;
// A srcset's candidates: each one's address, after the comma that ends the one before.
const CANDIDATE = /(^|,)(\s*)([^\s,]+)/g;

const quoted = (value: string) => value.startsWith('"') || value.startsWith("'");
const bare = (value: string) => (quoted(value) ? value.slice(1, -1) : value);
const requote = (value: string, inner: string) =>
  quoted(value) ? `${value[0]}${inner}${value[0]}` : inner;
/** A name that can be a file next to the page: no scheme (`https:`, `data:`), no `//`, no `#`. */
const isLocal = (name: string) => name !== "" && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(name);

/**
 * Where a picture may be read from: the real path of an absolute one (or `~/`) when it lies where
 * the page's reader serves files, else null.
 */
export type PicturePlace = (path: string) => Promise<string | null>;

/** The names a page gives its pictures. */
function pictureNames(page: string): Set<string> {
  const names = new Set<string>();
  for (const [, prefix = "", value = ""] of page.matchAll(ATTRIBUTE)) {
    const inner = bare(value);
    if (/srcset/i.test(prefix))
      for (const [, , , name = ""] of inner.matchAll(CANDIDATE)) names.add(name);
    else names.add(inner.trim());
  }
  for (const [, , value = ""] of page.matchAll(CSS_URL)) names.add(bare(value).trim());
  return new Set([...names].filter(isLocal));
}

interface Picture {
  address: string;
  size: number;
}

/**
 * A picture a page names, as a `data:` address: a file under the page's real `folder`, named from
 * there or by its absolute path, that `place` allows, a picture by its name and its bytes, and no
 * larger than `room`. Anything else is null.
 */
async function pagePicture(
  name: string,
  folder: string,
  place: PicturePlace,
  room: number,
): Promise<Picture | null> {
  let path: string;
  try {
    path = decodeURIComponent(name.split(/[?#]/, 1)[0] ?? "");
  } catch {
    return null;
  }
  if (path.includes("\0") || !isPictureName(path)) return null;
  const real = await place(isAbsolute(path) || path.startsWith("~/") ? path : join(folder, path));
  if (!real?.startsWith(folder.endsWith(sep) ? folder : folder + sep)) return null;
  const file = await open(real, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > Math.min(MAX_IMAGE_BYTES, room)) return null;
    const bytes = await file.readFile();
    const type = pictureType(bytes.subarray(0, 16));
    return type
      ? { address: `data:${type};base64,${bytes.toString("base64")}`, size: info.size }
      : null;
  } finally {
    await file.close();
  }
}

/**
 * The page, in the real folder `folder`, with the pictures it names under that folder that `place`
 * allows put in as `data:` addresses, at most `MAX_PAGE_PICTURE_BYTES` over all their uses.
 */
export async function withPictures(
  page: string,
  folder: string,
  place: PicturePlace,
): Promise<string> {
  const found = new Map<string, Picture>();
  let room = MAX_PAGE_PICTURE_BYTES;
  for (const name of pictureNames(page)) {
    if (found.size === MAX_PAGE_PICTURES) break;
    const picture = await pagePicture(name, folder, place, room).catch(() => null);
    if (!picture) continue;
    found.set(name, picture);
    room -= picture.size;
  }
  if (found.size === 0) return page;
  let left = MAX_PAGE_PICTURE_BYTES;
  const swap = (name: string) => {
    const picture = found.get(name.trim());
    if (!picture || picture.size > left) return name;
    left -= picture.size;
    return picture.address;
  };
  return page
    .replace(ATTRIBUTE, (_match, prefix: string, value: string) => {
      const inner = bare(value);
      const next = /srcset/i.test(prefix)
        ? inner.replace(CANDIDATE, (_candidate, comma: string, space: string, name: string) =>
            [comma, space, swap(name)].join(""),
          )
        : swap(inner);
      return prefix + requote(value, next);
    })
    .replace(
      CSS_URL,
      (_match, start: string, value: string, end: string) =>
        start + requote(value, swap(bare(value))) + end,
    );
}
