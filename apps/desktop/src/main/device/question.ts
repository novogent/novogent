import type { Translate } from "../strings.ts";

const NAME_MOST = 60;
const COMMAND_MOST = 400;
/** An answer sooner than this was a key or a click meant for what stood there before. */
const TOO_SOON_MS = 1_000;

/** Controls, line ends, unassigned characters, and those that show nothing or turn the text around. */
const HIDDEN = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/gu;
/** Marks piled on one letter, which draw over the lines around it. */
const PILED = /(\p{M}{2})\p{M}+/gu;

/**
 * Text of the server's on one line of a question, cut to `most` characters. A line end in it stays
 * visible as a sign, so the text cannot draw a line of the question's own.
 */
export function shown(text: string, most: number): string {
  // Far past what is shown, so that a text of a megabyte costs nothing.
  const start = text.slice(0, most * 20);
  const plain = start
    .replace(/\r\n|[\n\r\u2028\u2029\u0085]/g, " \u21b5 ")
    .replace(/\t/g, " ")
    .replace(HIDDEN, "")
    .replace(PILED, "$1")
    .replace(/\s+/g, " ")
    .trim();
  const signs = Array.from(plain);
  if (signs.length <= most && start.length === text.length) return plain;
  return `${signs.slice(0, most).join("").trimEnd()}\u2026`;
}

/** Keeps the direction of the server's text from turning the words around it. */
const apart = (text: string) => `\u2068${text}\u2069`;

export interface Question {
  /** The workspace's host, from the app's own settings. */
  host: string;
  bot: string;
  command: string;
}

/**
 * The system dialog for a question. The refusal is the first button, the default one and what
 * closing gives, so Return, Space and Escape all land on it. The command comes last: however long it
 * is, everything the app says itself stands above it.
 */
export function questionBox({ host, bot, command }: Question, t: Translate) {
  return {
    type: "question" as const,
    message: t("device.ask", { name: apart(shown(bot, NAME_MOST)) }),
    detail: [
      t("device.workspace", { host }),
      t("device.meaning"),
      t("device.others"),
      t("device.first", { command: apart(shown(command, COMMAND_MOST)) }),
    ].join("\n\n"),
    buttons: [t("device.refuse"), t("device.allow")],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  };
}

/** `hasty` came too soon to be an answer; `unasked` means that nobody could be asked. */
export type Verdict = "yes" | "no" | "hasty" | "unasked";

/** One question at a time over all workspaces, each dropped once its `signal` ends. */
export class Questions {
  private last: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** `show` gives the pressed button, or null when there is no window to ask in. */
  ask(
    show: (signal: AbortSignal) => Promise<number | null>,
    signal: AbortSignal,
  ): Promise<Verdict> {
    const asked = this.last.then(async (): Promise<Verdict> => {
      if (signal.aborted) return "unasked";
      const from = this.now();
      const button = await show(signal);
      // A box that closed with its question gives the button for closing, which nobody pressed.
      if (signal.aborted || button === null) return "unasked";
      if (this.now() - from < TOO_SOON_MS) return "hasty";
      return button === 1 ? "yes" : "no";
    });
    this.last = asked.catch(() => undefined);
    return asked.catch(() => "unasked");
  }
}
