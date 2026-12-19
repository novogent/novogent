// The fonts a Bot's page may set text in (PAGE_FONTS), as files of the app's own. The host hands
// their bytes into the page's frame: the frame's origin is opaque, so a font it asked for by address
// would need an open CORS rule, skip the service worker and load again for every frame.
import caveatLatin from "@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2?url";
import caveatExt from "@fontsource-variable/caveat/files/caveat-latin-ext-wght-normal.woff2?url";
import frauncesLatin from "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url";
import frauncesExt from "@fontsource-variable/fraunces/files/fraunces-latin-ext-wght-normal.woff2?url";
import geistMonoLatin from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import geistMonoExt from "@fontsource-variable/geist-mono/files/geist-mono-latin-ext-wght-normal.woff2?url";
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import interExt from "@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url";
import oswaldLatin from "@fontsource-variable/oswald/files/oswald-latin-wght-normal.woff2?url";
import oswaldExt from "@fontsource-variable/oswald/files/oswald-latin-ext-wght-normal.woff2?url";
import playfairLatin from "@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2?url";
import playfairExt from "@fontsource-variable/playfair-display/files/playfair-display-latin-ext-wght-normal.woff2?url";
import groteskLatin from "@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2?url";
import groteskExt from "@fontsource-variable/space-grotesk/files/space-grotesk-latin-ext-wght-normal.woff2?url";
import type { PageFontFace } from "@novogent/core";
import { PAGE_FONTS, type PageFontFamily } from "@novogent/tokens/page";

import roundo from "@/assets/fonts/roundo-variable.woff2?url";

// The two subsets that cover English and Turkish, as Fontsource splits every family; a letter
// outside them takes the stack's fallback.
const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT =
  "U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";
const EVERY = "U+0-10FFFF";

const split = (latin: string, ext: string) => [
  { url: latin, unicodeRange: LATIN },
  { url: ext, unicodeRange: LATIN_EXT },
];

const FILES: Record<PageFontFamily, { url: string; unicodeRange: string }[]> = {
  Inter: split(interLatin, interExt),
  Roundo: [{ url: roundo, unicodeRange: EVERY }],
  "Geist Mono": split(geistMonoLatin, geistMonoExt),
  "Space Grotesk": split(groteskLatin, groteskExt),
  Fraunces: split(frauncesLatin, frauncesExt),
  "Playfair Display": split(playfairLatin, playfairExt),
  Oswald: split(oswaldLatin, oswaldExt),
  Caveat: split(caveatLatin, caveatExt),
};

/** Each file read so far, kept for the next frame; a failed read is asked for again. */
const read = new Map<string, Promise<ArrayBuffer>>();

function bytesOf(url: string): Promise<ArrayBuffer> {
  const known = read.get(url);
  if (known) return known;
  const bytes = fetch(url).then((response) => {
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.arrayBuffer();
  });
  read.set(url, bytes);
  bytes.catch(() => read.delete(url));
  return bytes;
}

/** The files of `families` that could be read; text waits for none of them, it has fallbacks. */
export async function pageFontFaces(families: PageFontFamily[]): Promise<PageFontFace[]> {
  const faces = families.flatMap((family) => {
    const weight = PAGE_FONTS.find((font) => font.family === family)?.weight ?? "400";
    return FILES[family].map(async ({ url, unicodeRange }) => ({
      family,
      weight,
      unicodeRange,
      bytes: await bytesOf(url),
    }));
  });
  return (await Promise.allSettled(faces)).flatMap((face) =>
    face.status === "fulfilled" ? [face.value] : [],
  );
}
