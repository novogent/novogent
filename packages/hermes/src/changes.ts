import { z } from "zod";

// What a file edit changed, from the preview Hermes attaches to an edit tool's result
// (`inline_diff`: on the live `tool.complete` and, for a stored row, under
// `display_metadata.tool_result_metadata`). The preview is a terminal rendering of a unified diff:
// a "from → to" line per file, then its `+`, `-`, ` ` and `@@` lines, with colour codes, after a
// heading in Hermes's language; past its size cap it ends with a line saying how much it left out.

/** One file an edit changed, with the lines it added and removed. */
export interface FileChange {
  path: string;
  added: number;
  removed: number;
}

export interface FileChanges {
  files: FileChange[];
  /** Hermes cut its preview short, so a count can be higher than shown. */
  more: boolean;
}

const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const MAX_FILES = 50;

const shown = (path: string) => path.trim().replace(/^[ab]\//, "");

/** The files a rendered diff preview names, with their line counts; null when it names none. */
export function readInlineDiff(text: string): FileChanges | null {
  const files: FileChange[] = [];
  let current: FileChange | null = null;
  let more = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(COLOUR, "");
    if (line.startsWith("@@") || line.startsWith(" ") || line === "") continue;
    if (line.startsWith("+")) {
      if (current) current.added += 1;
      continue;
    }
    if (line.startsWith("-")) {
      if (current) current.removed += 1;
      continue;
    }
    const header = /^(.+?) → (.+)$/.exec(line);
    if (header?.[1] && header[2]) {
      const to = header[2].trim();
      const path = shown(to === "/dev/null" ? header[1] : to);
      const known = files.find((file) => file.path === path);
      current = known ?? { path, added: 0, removed: 0 };
      if (!known && files.length < MAX_FILES) files.push(current);
      else if (!known) more = true;
      continue;
    }
    // Before the first file it is the heading; after one, the note of what the preview left out.
    if (current) more = true;
  }
  return files.length ? { files, more } : null;
}

const metadataSchema = z.object({
  tool_result_metadata: z.object({ inline_diff: z.string() }).loose(),
});

/** The changes a stored tool row's display metadata carries, if any. */
export function changesFromMetadata(metadata: unknown): FileChanges | null {
  const parsed = metadataSchema.safeParse(metadata);
  return parsed.success ? readInlineDiff(parsed.data.tool_result_metadata.inline_diff) : null;
}
