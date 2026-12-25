/** How one helper of a Bot ended, read from the message Hermes writes when helpers report back. */
export interface HelperReport {
  goal: string;
  status: "done" | "failed" | "stopped";
  /** What it found, or for one that did not finish what stopped it and what it had so far. */
  summary?: string;
  /** What it was told while it worked and ended too soon to read. */
  unread?: string;
  seconds?: number;
  /** The batch it was sent off with and its place in it, by which its stored steps are found. */
  batch?: string;
  index?: number;
}

const HEAD = /^\[ASYNC DELEGATION [A-Z ]+ — ([^\s,\]]+)(?:, task (\d+)\/)?/gm;

const BATCH =
  /^--- [^\w\s]+ TASK \d+\/\d+(?:: ([\s\S]*?))? {2}\(status=([\w?-]+)([^)\n]*)\) ---$/gm;
const SINGLE =
  /^Original goal: ([\s\S]*?)\n(?:Context you provided|Toolsets|Role): [\s\S]*?^Status: ([\w-]+)([^\n]*)\n--- RESULT ---$/gm;
const EARLY = /^Task: ([\s\S]*?)\nStatus: ([\w-]+)([^\n]*)$/gm;

/** Where a helper's own words end: the paths and notes after them are for the Bot. */
const END =
  /\n(?:Full live transcript \(|Live transcript: |Handed off to you: |Child left \d+ background|\n*\[INTERNAL NOTIFICATION|\n*\[ASYNC DELEGATION )/;
const NOTE =
  /^(?:\(no summary — status=[\w?-]+(?:: ([\s\S]*))?\)|\([\w-]+: ([\s\S]*?)\)\nPartial output:\n[\s\S]*|Partial output:\n([\s\S]*)|The subagent (?:was interrupted|did not complete)[^\n]*\n?([\s\S]*)|Error: ([\s\S]*))$/;

/** What Hermes adds to a helper's words when it was told something it ended too soon to read. */
const UNREAD =
  /\s*\[steer did not land (?:— the subagent finished before it could be delivered|before the subagent stopped): ([\s\S]*?)(?:\](?=\)?\s*$|\)\nPartial output:)|$)/;

/** A helper's words without Hermes's note of what it never read, and that; a cut note names none. */
export function splitUnread(text: string): { said: string; unread?: string } {
  const found = UNREAD.exec(text);
  if (!found) return { said: text };
  const unread = found[0].endsWith("]") ? found[1]?.trim() : undefined;
  return { said: text.replace(found[0], () => ""), ...(unread ? { unread } : {}) };
}

const statusOf = (status: string): HelperReport["status"] =>
  status === "completed" || status === "success"
    ? "done"
    : status === "interrupted" || status === "cancelled"
      ? "stopped"
      : "failed";

/**
 * The helpers a completion message of Hermes reports on (agent/completion_notices/rendering.py: a
 * batch, a single helper, or the early notice that one of a batch failed), in the order it lists
 * them. Empty when the text holds no report in a known form.
 */
export function readHelperReports(text: string): HelperReport[] {
  const heads = [BATCH, SINGLE, EARLY]
    .map((form) => [...text.matchAll(form)])
    .find((found) => found.length > 0);
  const batches = [...text.matchAll(HEAD)];
  return (heads ?? []).flatMap((head, at) => {
    // One that Hermes continues by itself has not come back; its own report follows.
    if (head[2] === "waiting_to_resume") return [];
    const batch = batches.findLast((each) => each.index < head.index);
    const place = /^--- [^\w\s]+ TASK (\d+)\//.exec(head[0])?.[1] ?? batch?.[2] ?? "1";
    const next = heads?.[at + 1]?.index ?? text.length;
    const after = `${text.slice(head.index + head[0].length, next)}\n`;
    const words = after.slice(0, END.exec(after)?.index ?? after.length).trim();
    const { said, unread } = splitUnread(words);
    const status = statusOf(head[2] ?? "");
    const note = status === "done" ? null : NOTE.exec(said);
    const summary = note
      ? note
          .slice(1)
          .find((part) => part?.trim())
          ?.trim()
      : said;
    const seconds = /([\d.]+)s\b/.exec(head[3] ?? "")?.[1];
    return {
      goal: (head[1] ?? "").trim(),
      status,
      // A stopped helper leaves only the machine's words for the stop.
      ...(summary && status !== "stopped" ? { summary } : {}),
      ...(unread ? { unread } : {}),
      ...(seconds ? { seconds: Number(seconds) } : {}),
      ...(batch?.[1] ? { batch: batch[1], index: Number(place) - 1 } : {}),
    };
  });
}
