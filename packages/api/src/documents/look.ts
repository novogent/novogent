import {
  deliverables,
  documents,
  looks,
  type BotConnection,
  type HermesHub,
  type HermesInstall,
} from "@novogent/hermes";
import { profileFolder } from "@novogent/hermes/install";
import { findOffice } from "@novogent/installer/documents";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

import { LOOK_ROUNDS, type Look, type LookFinding } from "../schemas/documents";
import { extensionOf } from "../schemas/file-kinds";
import { draws, drawPdf } from "./office";
import { missingPictures } from "./office-zip";

// A Bot looks at a finished document as its reader will see it: code finds what code can, then the
// Bot opens pictures of the pages. It is the Bot's own check, so nothing here stops a hand-over
// (ADR-004); what could not be looked at is said in words.

/** Hermes's own cache folder of the profile, which `vision_analyze` reads. */
const PICTURES = join("cache", "novogent-looks");
const PICTURES_KEPT_MS = 24 * 60 * 60_000;
/** The pages one look shows; more cost more model use than a look is worth. */
const PAGES_SHOWN = 40;
const DRAW_MS = 120_000;

// pypdfium2 and Pillow come with the environment of Hermes's document skills. Pages go several to a
// picture: four slides, or two upright pages, stay readable and cost a quarter or half of the use.
const SCRIPT = `
import json, sys
import pypdfium2 as pdfium
import pypdfium2.raw as raw
from PIL import Image

source, folder, most = sys.argv[1], sys.argv[2], int(sys.argv[3])
pdf = pdfium.PdfDocument(source)
pages, sheets, waiting = [], [], []

def flush():
    if not waiting:
        return
    width = max(image.width for _, image in waiting)
    height = max(image.height for _, image in waiting)
    columns = min(2, len(waiting))
    rows = (len(waiting) + columns - 1) // columns
    sheet = Image.new("RGB", (width * columns + 12 * (columns - 1), height * rows + 12 * (rows - 1)), "#808080")
    for index, (_, image) in enumerate(waiting):
        sheet.paste(image, ((index % columns) * (width + 12), (index // columns) * (height + 12)))
    path = f"{folder}/pages-{waiting[0][0]}-{waiting[-1][0]}.png"
    sheet.save(path)
    sheets.append({"path": path, "first": waiting[0][0], "last": waiting[-1][0]})
    waiting.clear()

shape = None
for index in range(len(pdf)):
    page = pdf[index]
    words = page.get_textpage().get_text_range()
    drawn = sum(1 for _ in page.get_objects(filter=[raw.FPDF_PAGEOBJ_IMAGE]))
    pages.append({"words": words[:20000], "pictures": drawn})
    if index >= most:
        continue
    width, height = page.get_size()
    wide = width > height
    if shape is not None and shape != wide:
        flush()
    shape = wide
    waiting.append((index + 1, page.render(scale=960 / max(width, 1)).to_pil().convert("RGB")))
    if len(waiting) == (4 if wide else 2):
        flush()
flush()
print(json.dumps({"pages": pages, "sheets": sheets}))
`;

const drawnSchema = z.object({
  pages: z.array(z.object({ words: z.string(), pictures: z.number() })),
  sheets: z.array(z.object({ path: z.string(), first: z.number(), last: z.number() })),
});

/** Words a finished document still holds from its template, in English and Turkish. */
const PLACEHOLDER =
  /lorem ipsum|click to (?:add|edit)|(?:metin|başlık|alt başlık) eklemek için|\{\{[^{}\n]{1,60}\}\}|\[(?:insert|your|placeholder|add|buraya)\b[^\]\n]{0,60}\]/giu;

/** Marks of an open spot, in capitals only: "todo" is an everyday word in other languages. */
const OPEN_SPOT = /\bT(?:ODO|BD)\b|\bX{3,}\b/g;

export function findingsOf(
  pages: readonly { words: string; pictures: number }[],
  missing: readonly { page: number | null; target: string }[],
): LookFinding[] {
  const found: LookFinding[] = [];
  for (const [index, { words, pictures }] of pages.entries()) {
    const page = index + 1;
    if (!words.trim() && pictures === 0)
      found.push({ page, what: "empty-page", text: "Nothing stands on this page." });
    for (const word of new Set([
      ...(words.match(PLACEHOLDER) ?? []),
      ...(words.match(OPEN_SPOT) ?? []),
    ]))
      found.push({ page, what: "placeholder", text: word });
  }
  for (const { page, target } of missing)
    found.push({ page, what: "missing-picture", text: target.slice(0, 300) });
  return found.slice(0, 50);
}

const run = promisify(execFile);

async function drawPages(install: HermesInstall, pdf: Uint8Array, folder: string) {
  const python = await documents.documentsPython(install);
  const source = join(folder, "document.pdf");
  await writeFile(source, pdf, { mode: 0o600 });
  try {
    const { stdout } = await run(
      python,
      ["-I", "-c", SCRIPT, source, folder, String(PAGES_SHOWN)],
      {
        // The document may come from anywhere, so what reads it gets none of the server's settings.
        env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, HOME: homedir() },
        timeout: DRAW_MS,
        maxBuffer: 64 << 20,
        windowsHide: true,
      },
    );
    return drawnSchema.parse(JSON.parse(stdout));
  } finally {
    await rm(source, { force: true });
  }
}

/** Takes away the pictures of earlier looks, which nobody opens again. */
async function forgetOld(folder: string): Promise<void> {
  for (const name of await readdir(folder).catch(() => [])) {
    const path = join(folder, name);
    const info = await stat(path).catch(() => null);
    if (info && Date.now() - info.mtimeMs > PICTURES_KEPT_MS)
      await rm(path, { recursive: true, force: true });
  }
}

/** How often a Bot looked at a document lately, by Bot and path. */
const rounds = new Map<string, { count: number; at: number }>();
/** A look this long after the last one is new work on the file, such as a change a person asked for. */
const ROUNDS_MS = 15 * 60_000;

function roundOf(key: string): number {
  const now = Date.now();
  for (const [each, { at }] of rounds) if (now - at > ROUNDS_MS) rounds.delete(each);
  return (rounds.get(key)?.count ?? 0) + 1;
}

const notLooked = (reason: Extract<Look, { looked: false }>["reason"], next: string): Look => ({
  looked: false,
  reason,
  next,
});

const HAND_OVER = "Hand the file over and add one line in the person's language:";

/** Reads one of the Bot's own files as its reader will see it. `anyway` shows pages code faulted. */
export async function lookAt(
  hub: HermesHub,
  bot: BotConnection,
  installation: string | undefined,
  { path, anyway }: { path: string; anyway: boolean },
): Promise<Look> {
  if (!(await looks.readLooks(hub.api, bot.profile)))
    return notLooked(
      "off",
      "The person turned this check off for you. Hand the file over and do not say that you looked at it.",
    );
  const key = `${bot.profile}\0${path}`;
  const round = roundOf(key);
  if (round > LOOK_ROUNDS)
    return notLooked(
      "rounds",
      `You looked at this file ${LOOK_ROUNDS} times. ${HAND_OVER} what still is not right, with the page and the reason.`,
    );
  const { bytes, name } = await deliverables.readDeliverable(hub.install, bot, path);
  const extension = extensionOf(name);
  if (extension !== "pdf" && !draws(extension))
    return notLooked("cannot-draw", "Only slides, Word and PDF files are drawn as pages.");
  const program = extension === "pdf" ? null : findOffice(installation);
  if (extension !== "pdf" && !program)
    return notLooked(
      "cannot-draw",
      `${HAND_OVER} "Not looked at: this file cannot be drawn on this computer." Do not claim a check. An owner sets drawing up in Novogent by opening a file of slides.`,
    );
  const pdf = program ? await drawPdf(program, bytes, extension) : bytes;
  const failed = notLooked(
    "failed",
    `The file could not be drawn, so it may be damaged. Open it with your document tools, and if it is sound, hand it over with one line in the person's language: "Not looked at: this file could not be drawn."`,
  );
  if (!pdf) return failed;

  const folder = join(profileFolder(hub.install, bot.profile), PICTURES);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await forgetOld(folder);
  const work = await mkdtemp(join(folder, "look-"));
  const drawn = await drawPages(hub.install, pdf, work).catch(() => null);
  if (!drawn || drawn.pages.length === 0) {
    await rm(work, { recursive: true, force: true });
    return failed;
  }
  const { pages, sheets } = drawn;
  const found = findingsOf(pages, missingPictures(bytes));
  rounds.set(key, { count: round, at: Date.now() });
  // The last look gives the pictures whatever code found, so that it ends in a hand-over.
  if (found.length > 0 && !anyway && round < LOOK_ROUNDS) {
    await rm(work, { recursive: true, force: true });
    return {
      looked: true,
      pages: pages.length,
      round,
      roundsLeft: LOOK_ROUNDS - round,
      found,
      pictures: [],
      next: "Repair what was found and run this again. If all of it is meant to be so, run it again with `anyway` true to get the pictures.",
    };
  }
  return {
    looked: true,
    pages: pages.length,
    round,
    roundsLeft: LOOK_ROUNDS - round,
    found,
    pictures: sheets.map(({ path: picture, first, last }) => ({
      path: picture,
      pages: first === last ? String(first) : `${first}-${last}`,
    })),
    next: [
      "Open each picture with `vision_analyze` and look for text that is cut off or runs out of its box, things that lie over each other, text too small to read and pictures that are missing.",
      pages.length > PAGES_SHOWN
        ? `Only the first ${PAGES_SHOWN} of ${pages.length} pages are drawn, so say how many you looked at.`
        : "",
      `Repair what you find and run this again while \`roundsLeft\` is above 0. ${HAND_OVER} how many pages you looked at, and what is still not right with its page and reason.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}
