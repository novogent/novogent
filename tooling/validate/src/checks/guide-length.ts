import { sourceFor } from "../i18n-catalog";
import type { CheckDefinition, Violation } from "../types";

/**
 * Check: Guide length
 *
 * `hermes-plugin/skills/guide/SKILL.md` reaches a routine's run, a card's worker and a chat with an
 * older prompt as one note, and Hermes writes a note above its limit to a file and shows the Bot a
 * short preview. `TEXT_MAX_CHARS` in `hermes-plugin/guide.py` is the room its text has;
 * `tests/test_guide.py` proves that number against the note a Bot is told. Details belong in the
 * guide's `references/`, which a Bot reads on demand and this limit does not cover.
 */

const CHECK_ID = "guide-length";
const GUIDE = "hermes-plugin/skills/guide/SKILL.md";
const OWNER = "hermes-plugin/guide.py";
const FRONT_MATTER_END = "\n---\n";

/** The text a Bot is told: without the front matter, trimmed as `read()` in guide.py trims it. */
const toldText = (content: string): string => {
  const end = content.indexOf(FRONT_MATTER_END, 3);
  return (end === -1 ? content : content.slice(end + FRONT_MATTER_END.length)).trim();
};

export const guideLength: CheckDefinition = {
  id: CHECK_ID,
  name: "Guide length",
  severity: "error",
  extensions: [".md"],
  fileFilter: (relativePath) => relativePath === GUIDE,

  check: (ctx): Violation[] => {
    const refuse = (message: string, suggestion: string): Violation[] => [
      {
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line: 1,
        column: 1,
        message,
        suggestion,
      },
    ];
    const owner = sourceFor(ctx.repoRoot, ctx.mode).read(OWNER) ?? "";
    const limit = Number(/^TEXT_MAX_CHARS = ([\d_]+)$/m.exec(owner)?.[1]?.replaceAll("_", ""));
    if (!limit)
      return refuse(
        `${OWNER} sets no TEXT_MAX_CHARS, so the guide's length is unchecked.`,
        "Set it there as a plain number.",
      );
    // Hermes counts code points, as Python does.
    const length = [...toldText(ctx.content)].length;
    if (length <= limit) return [];
    return refuse(
      `The guide's text has ${length} characters, ${length - limit} more than the ${limit} a Bot is told whole.`,
      "Shorten it, or move details to a file under references/.",
    );
  },
};
