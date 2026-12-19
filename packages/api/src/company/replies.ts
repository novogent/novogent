import { deliverables, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { viewDataProblem } from "../schemas/views";
import { pageChecks } from "./page-checks";

// A Bot never sees how its reply showed in the chat, so a reply whose file, widget, HTML or picture
// did not show, or whose page came out hard to read, would repeat that mistake. The plugin's
// `pre_llm_call` hook sends the Bot's last reply here before its next turn, and the notes this
// answers go into that turn.

export const replyArgs = z.object({ text: z.string().max(200_000) });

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
) => Promise<{ id: string; schema: Record<string, unknown> } | null>;

const NOT_SERVED =
  "the file is missing, or outside your own folder in the working folder and Hermes's caches";

/**
 * One English line for each part of `text` the chat could not show, in the order a reader meets
 * them, then one for each page that showed with a fault people's screens measured.
 */
export async function replyNotes(
  hub: HermesHub,
  profile: string,
  text: string,
  markdown: (text: string) => ReplyMarkdown,
  viewNamed: ViewNamed,
): Promise<string[]> {
  const { workspace } = hub.bot(profile);
  const shown = await deliverables.findDeliverables(hub.install, workspace, text);
  const read = markdown(shown.text);
  const previews: string[] = [];
  const faults: string[] = [];
  for (const file of read.previews) {
    if (!(await deliverables.previewShows(hub.install, workspace, file))) {
      previews.push(file);
      continue;
    }
    const fault = pageChecks.take(profile, { kind: "file", id: file });
    if (fault) faults.push(`::preview{file="${file}"} showed, but ${fault}. Correct the file.`);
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
    const fault = view && !problem ? pageChecks.take(profile, { kind: "view", id: view.id }) : null;
    if (fault)
      faults.push(
        `\`\`\`view ${name} showed, but ${fault}. Correct its template with views.save, so every later reply is right.`,
      );
  }
  return [
    ...previews.map((file) => `::preview{file="${file}"} showed nothing: ${NOT_SERVED}.`),
    ...shown.unserved.map(
      (path) => `MEDIA:${path} handed nothing over and showed as text: ${NOT_SERVED}.`,
    ),
    ...(read.html.length > 0
      ? [
          `${read.html.join(", ")} showed as plain text: the chat draws no HTML apart from the <details> fold. Use Markdown, a widget card, a mermaid chart or a ::preview page.`,
        ]
      : []),
    ...[...read.widgets, ...views].map(
      (problem) => `${problem}, so the person saw an empty card in its place.`,
    ),
    ...read.pictures.map(
      (url) =>
        `The picture ${url} showed only as a link: the chat loads no picture by its address. Save it in your own folder and hand it over with MEDIA:.`,
    ),
    ...faults,
  ];
}
