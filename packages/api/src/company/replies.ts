import type { Database } from "@novogent/db";
import { deliverables, type BotConnection, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import type { DrawnPage, PageFindings, PageProof } from "../schemas/pages";
import { viewDataProblem, type ViewVersion } from "../schemas/views";
import { pageChecks } from "./page-checks";
import { pageStyles, pageVersion, viewStyles } from "./page-styles";

// A Bot never sees how its reply shows in the chat, so a reply whose file, widget, HTML or picture
// does not show, or whose page is hard to read, would repeat that mistake. The plugin sends a reply
// here twice: the Bot itself, before it sends one (`check_reply`, with `draw`), and its
// `pre_llm_call` hook, the last one before the next turn. The notes go to the Bot.

export const replyArgs = z.object({
  text: z.string().max(200_000),
  /** Has an app of the person who started the turn draw the reply's pages: it is not sent yet. */
  draw: z.boolean().default(false),
});

/**
 * What the chat's Markdown made of a reply, as core's parser reads it (`markdownReport`); the
 * server hands it in, because core builds on this package.
 */
export interface ReplyMarkdown {
  previews: string[];
  html: string[];
  pictures: string[];
  widgets: string[];
  /** Each ```view fence: the view it names and its data, or what kept it from being read. */
  views: { name: string; data: unknown; problem: string | null }[];
}

/** The view a reply names, as it stands now; null when none has that name. */
export type ViewNamed = (
  name: string,
) => Promise<Pick<ViewVersion, "id" | "schema" | "template" | "sample"> | null>;

/** How a reply comes out: a line for each part to correct, and what came of drawing its pages. */
export interface ReplyCheck {
  notes: string[];
  pages?: string;
}

const NOT_SERVED =
  "the file is missing, or outside your own folder in the working folder and Hermes's caches";

/**
 * No page starts being drawn this long after the check began, so the answer reaches the Bot before
 * its tool gives up (`DRAW_TIMEOUT_S` in hermes-plugin/replies.py).
 */
const START_DRAWING_MS = 15_000;

/** What drawing a reply's pages came to, for the Bot that asked. */
function drawingLine(drawn: string[], undrawn: string[]): string | undefined {
  const lines = [
    ...(drawn.length > 0
      ? [`Drawn at a phone's width in light and dark, and measured: ${drawn.join(", ")}.`]
      : []),
    ...(undrawn.length > 0
      ? [
          `Not drawn: only an open Novogent app of the person whose message started this turn draws a page, and none did in time: ${undrawn.join(", ")}. How it looks is unchecked; send the reply, and you hear of a fault once a person sees it.`,
        ]
      : []),
  ];
  return lines.length > 0 ? lines.join(" ") : undefined;
}

export interface ReplyFiles {
  shown(text: string): Promise<{ text: string; unserved: string[] }>;
  shows(file: string): Promise<boolean>;
  page(file: string): Promise<string | null>;
}

export function replyFiles(hub: HermesHub, bot: BotConnection): ReplyFiles {
  return {
    shown: async (text) => {
      const shown = await deliverables.findDeliverables(hub.install, bot, text);
      return { text: shown.text, unserved: shown.unserved };
    },
    shows: (file) => deliverables.previewShows(hub.install, bot, file),
    page: async (file) => {
      const preview = await deliverables.readPreview(hub.install, bot, file);
      return preview.kind === "page" ? preview.text : null;
    },
  };
}

/**
 * One English line for each part of `text` the chat cannot show, in the order a reader meets them,
 * then one for each page that shows with a fault. A fault is what people's screens measured of a
 * reply they saw, or with `draw` what an open app measures of one that is not sent yet.
 */
export async function checkReply(
  files: ReplyFiles,
  profile: string,
  text: string,
  {
    db,
    markdown,
    viewNamed,
    draw,
  }: {
    db: Database;
    markdown: (text: string) => ReplyMarkdown;
    viewNamed: ViewNamed;
    /** Draws one page; null when no app did in time. */
    draw: ((proof: PageProof) => Promise<PageFindings[] | null>) | null;
  },
): Promise<ReplyCheck> {
  const drawn: string[] = [];
  const undrawn: string[] = [];
  const began = Date.now();
  /** The page's fault as a clause: from a drawing made now, or from the screens that showed it. */
  const faultOf = async (
    label: string,
    page: { kind: DrawnPage["kind"]; id: string },
    proofOf: () => Promise<{ page: DrawnPage; proof: PageProof } | null>,
  ): Promise<string | null> => {
    if (!draw) return pageChecks(db).take(profile, page);
    const asked = await proofOf();
    // A file that is no page is handed over, so there is nothing to draw.
    if (!asked) return null;
    const inTime = Date.now() - began < START_DRAWING_MS;
    const findings: PageFindings[] | null = inTime ? await draw(asked.proof) : null;
    (findings ? drawn : undrawn).push(label);
    return findings ? pageChecks(db).proved(profile, asked.page, findings) : null;
  };
  const shown = await files.shown(text);
  const read = markdown(shown.text);
  const previews: string[] = [];
  const faults: string[] = [];
  for (const file of read.previews) {
    if (!(await files.shows(file))) {
      previews.push(file);
      continue;
    }
    const fault = await faultOf(file, { kind: "file", id: file }, async () => {
      const text = await files.page(file);
      if (text === null) return null;
      const version = pageVersion(text);
      return {
        page: { kind: "file", path: file, version },
        proof: { page: text, css: await pageStyles(text), data: null, offline: false },
      };
    });
    if (fault) faults.push(`::preview{file="${file}"} shows, but ${fault}. Correct the file.`);
  }
  const views: string[] = [];
  for (const { name, data, problem: unread } of read.views) {
    if (unread) {
      views.push(unread);
      continue;
    }
    const view = await viewNamed(name);
    const problem = view
      ? viewDataProblem(view.schema, data)
      : "names no registered view (views.list lists them)";
    if (problem)
      views.push(`\`\`\`view ${name} ${view ? "data does not meet its schema: " : ""}${problem}`);
    const fault =
      view && !problem
        ? await faultOf(`view ${name}`, { kind: "view", id: view.id }, async () => ({
            page: { kind: "view", version: view.id },
            proof: { page: view.template, css: await viewStyles(view), data, offline: true },
          }))
        : null;
    if (fault)
      faults.push(
        `\`\`\`view ${name} shows, but ${fault}. Correct its template with views.save, so every later reply is right.`,
      );
  }
  const notes = [
    ...previews.map((file) => `::preview{file="${file}"} shows nothing: ${NOT_SERVED}.`),
    ...shown.unserved.map(
      (path) => `MEDIA:${path} hands nothing over and shows as text: ${NOT_SERVED}.`,
    ),
    ...(read.html.length > 0
      ? [
          `${read.html.join(", ")} shows as plain text: the chat draws no HTML apart from the <details> fold. Use Markdown, a widget card, a mermaid chart or a ::preview page.`,
        ]
      : []),
    ...[...read.widgets, ...views].map(
      (problem) => `${problem}, so the person sees an empty card in its place.`,
    ),
    ...read.pictures.map(
      (url) =>
        `The picture ${url} shows only as a link: the chat loads no picture by its address. Save it in your own folder and hand it over with MEDIA:.`,
    ),
    ...faults,
  ];
  return { notes, pages: drawingLine(drawn, undrawn) };
}
