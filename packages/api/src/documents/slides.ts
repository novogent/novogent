import { deliverables, type HermesInstall } from "@novogent/hermes";
import { findOffice } from "@novogent/installer/documents";
import { setTimeout as wait } from "node:timers/promises";

import type { Context } from "../context";
import { companyBot } from "../company/identity";
import type { HistoryItem } from "../schemas/chat";
import { isSlides, type SlidesView } from "../schemas/documents";
import { extensionOf, SLIDES_MAX } from "../schemas/file-kinds";
import { drawPdf } from "./office";
import { slideWords } from "./office-zip";

/** How long one answer waits for the drawing. A tunnel ends a request that stays silent longer. */
const WAIT_MS = 20_000;
const WAITED = Symbol("waited");

/**
 * A file's slides as a person sees them: drawn, still being drawn, or their words where nothing
 * draws them. Only a `.pptx` gives its words without a program.
 */
export async function drawSlides(
  installation: string | undefined,
  name: string,
  bytes: Uint8Array,
): Promise<SlidesView> {
  const extension = extensionOf(name);
  const words = (reason: "noProgram" | "failed"): SlidesView => ({
    state: "words",
    reason,
    slides: extension === "pptx" ? slideWords(bytes, SLIDES_MAX) : null,
  });
  if (!isSlides(name)) return { state: "words", reason: "failed", slides: null };
  const program = findOffice(installation);
  if (!program) return words("noProgram");
  const answered = new AbortController();
  const drawn = await Promise.race([
    drawPdf(program, bytes, extension),
    wait(WAIT_MS, WAITED, { signal: answered.signal }),
  ]).finally(() => answered.abort());
  if (drawn === WAITED) return { state: "preparing" };
  if (!drawn) return words("failed");
  return {
    state: "ready",
    pdf: new File([drawn], `${name}.pdf`, { type: "application/pdf" }),
  };
}

/** A reply older than this was opened, or passed over, already. */
const FRESH_MS = 10 * 60_000;

async function prepare(
  install: HermesInstall,
  bot: Parameters<typeof deliverables.readDeliverable>[1],
  program: string,
  path: string,
): Promise<void> {
  const { bytes, name } = await deliverables.readDeliverable(install, bot, path);
  await drawPdf(program, bytes, extensionOf(name));
}

/**
 * Starts drawing the slides a Bot handed over in the last minutes, so they are there when a person
 * opens them. `items` still hold the files' own paths. Nothing waits for it, and a Bot on another
 * computer has its slides drawn when they are opened.
 */
export function prepareSlides(
  context: Pick<Context, "hermes" | "installations" | "installation">,
  botId: string,
  items: readonly HistoryItem[],
): void {
  const since = Date.now() - FRESH_MS;
  const paths = items.flatMap((item) =>
    item.kind === "message" && item.role === "assistant" && (item.at ?? 0) * 1000 >= since
      ? (item.files ?? []).flatMap(({ name, path }) => (isSlides(name) ? [path] : []))
      : [],
  );
  if (paths.length === 0) return;
  void (async () => {
    const program = findOffice(context.installation);
    if (!program || (await context.installations?.remoteBinding(botId))) return;
    const hub = await context.hermes(botId);
    const bot = companyBot(hub, botId);
    for (const path of new Set(paths)) await prepare(hub.install, bot, program, path);
  })().catch(() => undefined);
}
