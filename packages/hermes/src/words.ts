// What the installed Hermes reads in the text of a turn besides words: a command, a reference it
// replaces with a file, and the marks that say a part is not the person's. Every text a connection
// sends passes here, read the way Hermes reads it, whoever the sender is.

/** Python's `\s`, which Hermes's patterns use: it has U+001C to U+001F and U+0085, and no U+FEFF. */
const SPACE = String.raw`\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000`;

// The leaked paste markers Hermes takes out of a prompt before it reads it, in its order
// (`hermes_cli/input_sanitize.py`).
const PASTE_WRAPPERS = ["\u001b[200~", "\u001b[201~", "^[[200~", "^[[201~"];
const PASTE_REMAINS: readonly (readonly [RegExp, string])[] = [
  [new RegExp(String.raw`(^|[${SPACE}>:\])])\[200~`, "g"), "$1"],
  [new RegExp(String.raw`\[201~(?=$|[${SPACE}<[():;.,!?])`, "g"), ""],
  [new RegExp(String.raw`(^|[${SPACE}>:\])])00~`, "g"), "$1"],
  [new RegExp(String.raw`01~(?=$|[${SPACE}<[():;.,!?])`, "g"), ""],
];
const PASTE_ARTIFACT = "~[[e";

function withoutPasteMarkers(text: string): string {
  let kept = text;
  for (const wrapper of PASTE_WRAPPERS) kept = kept.replaceAll(wrapper, "");
  for (const [marker, left] of PASTE_REMAINS) kept = kept.replace(marker, left);
  let end = kept.length;
  while (kept.endsWith(PASTE_ARTIFACT, end)) end -= PASTE_ARTIFACT.length;
  if (kept.length - end < 4 * PASTE_ARTIFACT.length) return kept;
  if (kept.endsWith("[e", end)) end -= 2;
  else if (kept.endsWith("[", end)) end -= 1;
  return kept.slice(0, end);
}

/**
 * The text as Hermes reads it, so that its own cleaning changes nothing more: a marker that only
 * appears once another is taken out loses the `~` every marker needs.
 */
export function settled(text: string): string {
  if (!text.includes("~")) return text;
  const once = withoutPasteMarkers(text);
  return withoutPasteMarkers(once) === once ? once : once.replaceAll("~", "\uff5e");
}

// Hermes skips blank space and leading lines of attachment references, then takes a `/` for a
// command (`_command_text` in `gateway/platforms/event.py`). Any leading `@` line counts here.
const OPENS_COMMAND = new RegExp(String.raw`^(?:[${SPACE}\ufeff]|@[^\n]*\n)*/`);

/** Whether Hermes could run the text as a command when nothing stands in front of it. */
export const opensCommand = (text: string): boolean => OPENS_COMMAND.test(settled(text));

// `REFERENCE_PATTERN` in Hermes's `agent/context_references.py`. The letters before the `@` are
// only the ASCII ones, so this finds everything Hermes does and a little more.
const BEFORE = "(?<![A-Za-z0-9_/])";
const WHOLE_FOLDER = "(?:diff|staged)(?![A-Za-z0-9_])";
const REFERENCE = new RegExp(
  `${BEFORE}@(?=${WHOLE_FOLDER}|(?:file|folder|git|url):[^${SPACE}])`,
  "g",
);
const FOLDER_REFERENCE = new RegExp(
  `${BEFORE}@(?:${WHOLE_FOLDER}|(?:file|folder|git):[^${SPACE}])`,
);

/** Whether Hermes would read a file, a listing or the history of the working folder into the text. */
export const namesFolderFiles = (text: string): boolean => FOLDER_REFERENCE.test(settled(text));

// The words Hermes and Novogent put around what is not the person's own; `company/decision-mark.ts`,
// `lookout/mark.ts` and `voice-note.ts` in `packages/api` read theirs back.
const SERVER_MARK =
  /\[(?=Novogent (?:decision|answer|secret|scan|settings|carry|wait|plan|mail) |User message\]|Internal notification, not user input\]|The user sent an image~)/gi;
const COMPOSED_MARK = /\[(?=Novogent note |User sent audio:)/gi;
const FILE_CONTEXT = /--- (?=Attached Context ---)/gi;

const withoutServerMarks = (text: string) =>
  text.replace(SERVER_MARK, "\uff3b").replace(FILE_CONTEXT, "\u2014 ");
const withoutMarks = (text: string) => withoutServerMarks(text).replace(COMPOSED_MARK, "\uff3b");

/** What a person typed, with nothing in it that reads back as a mark of the server or of Hermes. */
export const typedWords = (text: string): string => withoutMarks(settled(text));

/**
 * A person's message as it goes behind their label. The server may have put the mark of a lookout
 * note or a voice note in it, around words that passed `typedWords`.
 */
export const personWords = (text: string): string => withoutServerMarks(settled(text));

const inert = (text: string): string => settled(text).replace(REFERENCE, "\uff20");

/**
 * Words of a person, a Bot or a recording that the server puts inside a text of its own: no
 * reference in them works and no mark in them reads as the server's.
 */
export const quotedWords = (text: string): string => withoutMarks(inert(text));

/**
 * Text that goes out under nobody's label. It holds words of people and Bots, so no reference in it
 * works and it never opens a command. A server's turn keeps the one mark it opens with; a `hidden`
 * prompt, which an app or a page may have written, keeps none.
 */
export function unsignedWords(text: string, hidden = false): string {
  const own = inert(text);
  const words =
    hidden || !own.startsWith("[Novogent ")
      ? withoutMarks(own)
      : own.charAt(0) + withoutMarks(own.slice(1));
  return OPENS_COMMAND.test(words) ? `[Message] ${words}` : words;
}

// The signature `ask_teammate` puts before a Bot's words (`company/teammate-message.ts` in
// `packages/api` reads it back): the name, then the handle, a profile or a company Bot id.
const SIGNED = /^(Message from )([^\n]*?)( \(@(?:b~[a-f0-9]{32}|[a-z0-9][a-z0-9_-]{0,63})\): )/;

/**
 * A teammate's signed message with only the Bot's name and words cleaned: its handle reads like a
 * reference (`@diff`) or a paste marker (`b~`), and the reader matches it as it was written.
 * Cleaning it again changes nothing, so a caller may keep a digest of exactly what goes out.
 */
export function relayedWords(message: string): string {
  const [signature, from, name = "", handle] = SIGNED.exec(message) ?? [];
  if (signature === undefined) return unsignedWords(message);
  return `${from}${quotedWords(name)}${handle}${quotedWords(message.slice(signature.length))}`;
}

// `/loop` runs its prompt as a command when it opens with a slash (`fire_tick` in
// `hermes_cli/loops.py`). Its flags, `every` and the interval stand before the prompt in any order,
// and Python's `\d` in the interval is a digit of any script.
const LOOPS_COMMAND = new RegExp(
  `^(?:[${SPACE}]*(?:--forever|--later|--times[${SPACE}]+[^${SPACE}]+|every|\\p{N}[^${SPACE}]*)(?=[${SPACE}]))*[${SPACE}]*/`,
  "iu",
);
// `/goal gate add` keeps a shell line Hermes runs after every reply (`hermes_cli/goal_command.py`).
const KEEPS_SHELL_LINE = new RegExp(`^[${SPACE}]*gate[${SPACE}]+add(?![A-Za-z0-9_])`, "i");

/** Whether a command would leave Hermes another command or a shell line to run by itself later. */
export function keepsCommand(name: string, arg: string): boolean {
  const command = name.toLowerCase();
  return (
    (command === "loop" && LOOPS_COMMAND.test(arg)) ||
    (command === "goal" && KEEPS_SHELL_LINE.test(arg))
  );
}
