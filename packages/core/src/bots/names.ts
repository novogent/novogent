import { BOT_NAME_MAX } from "@novogent/api/schemas/bots";

export { plainName, profileNameFor } from "@novogent/api/schemas/bots";

/** Names the empty name field suggests, in turn, leaving out names a Bot here already has. */
export const NAME_SUGGESTIONS = [
  "Atlas",
  "Nova",
  "Mira",
  "Kai",
  "Lina",
  "Ela",
  "Remy",
  "Iris",
  "Milo",
  "Defne",
] as const;

const key = (name: string) => name.trim().toLocaleLowerCase();

/** The suggestions nobody here uses yet; all of them when every one is taken. */
export function freeNames(taken: Iterable<string>): readonly string[] {
  const used = new Set([...taken].map(key));
  const left = NAME_SUGGESTIONS.filter((name) => !used.has(key(name)));
  return left.length ? left : NAME_SUGGESTIONS;
}

/** The first of a template's names that no Bot here has. */
export function suggestName(names: readonly string[], taken: Iterable<string>): string {
  const used = new Set([...taken].map(key));
  return names.find((name) => !used.has(key(name))) ?? names[0] ?? "";
}

/** Why a typed name cannot be used, or null when it can. */
export function botNameIssue(name: string): "empty" | "long" | null {
  const trimmed = name.trim();
  if (!trimmed) return "empty";
  if (trimmed.length > BOT_NAME_MAX) return "long";
  return null;
}

/**
 * The name a Bot file suggests for the Bot it brings in: "atlas-20261128-101500.tar.gz" (Hermes's
 * own export) and "atlas.tar.gz" (Novogent's) both suggest "atlas".
 */
export function botNameFromFile(fileName: string): string {
  return fileName
    .replace(/\.(tar\.gz|tgz|gz)$/i, "")
    .replace(/-\d{8}-\d{6}$/, "")
    .trim();
}
