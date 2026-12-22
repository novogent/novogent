// The files Hermes takes for a project's instructions, and gives a Bot as such, once it opens
// anything beside them (`_HINT_FILENAMES` in `agent/subdirectory_hints.py`, and the ones
// `agent/prompt_builder.py` reads in the folder a chat runs in).
const INSTRUCTIONS = new Set([
  "agents.override.md",
  "agents.md",
  "claude.md",
  ".cursorrules",
  ".hermes.md",
  "hermes.md",
]);

/**
 * The name a file a person sends is kept under in a folder several people's files share: its own,
 * or with `.txt` behind it where Hermes would read the file to every Bot as instructions. A disk
 * that ignores letter case finds a file by any name that folds to it, so names are compared folded.
 */
export function uploadName(name: string): string {
  const folded = name.normalize("NFKC").toUpperCase().toLowerCase();
  return INSTRUCTIONS.has(folded.replace(/[\s.]+$/, "")) ? `${name}.txt` : name;
}
