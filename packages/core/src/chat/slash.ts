import type { Command } from "@novogent/api/schemas/chat";

/**
 * The chat's own commands, which it runs itself; their words come from the `chat` group. `model`
 * opens the model sheet, which changes the Bot's model; Hermes's own `/model` would change only
 * this session's.
 */
export const OWN_COMMANDS = ["goal", "btw", "background", "stop", "model"] as const;
export type OwnCommand = (typeof OWN_COMMANDS)[number];

/**
 * A slash command at the start of a message: "/goal Ship it" is `{ name: "goal", arg: "Ship it" }`.
 * A path ("/etc/hosts") or a lone slash is not a command.
 */
export function parseSlash(text: string): { name: string; arg: string } | null {
  const match = /^\/([a-z0-9][a-z0-9_-]{0,63})(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!match?.[1]) return null;
  return { name: match[1].toLowerCase(), arg: (match[2] ?? "").trim() };
}

/** The palette's query while a command name is being typed ("/go" is "go"), else null. */
export function paletteQuery(text: string): string | null {
  const match = /^\/([a-z0-9_-]*)$/i.exec(text);
  return match ? (match[1] ?? "").toLowerCase() : null;
}

export type PaletteItem =
  | { own: true; name: OwnCommand; takesArgument: boolean }
  /** A command of the Bot's Hermes, with Hermes's own (English) description. */
  | { own: false; name: string; takesArgument: boolean; description: string };

/** The palette rows for a query: the chat's own commands first, then Hermes's, by name match. */
export function paletteItems(query: string, hermes: Command[]): PaletteItem[] {
  const own: PaletteItem[] = OWN_COMMANDS.map((name) => ({
    name,
    own: true,
    takesArgument: name === "goal" || name === "btw" || name === "background",
  }));
  const rest: PaletteItem[] = hermes.map((command) => ({
    name: command.name,
    own: false,
    takesArgument: command.takesArgument,
    description: command.description,
  }));
  const all = [...own, ...rest];
  if (!query) return all;
  const starts = all.filter((item) => item.name.startsWith(query));
  const contains = all.filter((item) => !item.name.startsWith(query) && item.name.includes(query));
  return [...starts, ...contains];
}
