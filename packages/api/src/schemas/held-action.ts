import { z } from "zod";

import { isZone, zonedInstant } from "./time-zone.ts";

// What a held send does, read from its call, so a person judges an invitation by looking at an
// invitation. The call comes from any tool, so nothing here guesses: an argument with no place in
// the drawing is kept in `more`, and a call that cannot be read whole has no drawing (`null`),
// which leaves the text a draft always has.

/** An argument the drawing has no place for, by its name in words. */
export interface MoreArgument {
  name: string;
  value: string | boolean;
}

/** A time a call names: a moment, a whole day, or words that name no moment, as they stand. */
export type HeldTime = { at: number } | { day: string } | { text: string };

type Drawn =
  | {
      kind: "mail";
      to: string[];
      cc: string[];
      bcc: string[];
      subject: string | null;
      body: string;
      files: string[];
    }
  | { kind: "message"; to: string[]; text: string; files: string[] }
  | {
      kind: "invitation";
      title: string | null;
      start: HeldTime;
      end: HeldTime | null;
      place: string | null;
      guests: string[];
      calendar: string | null;
      details: string | null;
      /** Who gets an email about it; null where the call does not say. */
      tells: "all" | "outside" | "none" | null;
    }
  | { kind: "change"; rows: { field: string; before: string; after: string }[] }
  | { kind: "cells"; place: string | null; rows: string[][] };

/** A held send as people know the thing it makes. */
export type HeldAction = Drawn & { more: MoreArgument[] };

const heldCallSchema = z.object({ tool: z.string(), args: z.record(z.string(), z.unknown()) });

/** The call holds something the drawing cannot show whole. */
class Unreadable extends Error {
  override name = "Unreadable";
}

const MORE_MAX = 30;

const list = (words: string) => words.split(" ");
const MAIL_TO = list(
  "to recipient recipients recipientemail recipientemails toemail toemails toaddress email emails",
);
const MESSAGE_TO = list(
  "to recipient recipients tonumber phonenumber phone channel channelid channelname chatid user userid username target",
);
const AGENT_TO = list("agent agentname capability name");
const BODY = list("body text message content html htmlbody messagebody markdowntext");
const AGENT_BODY = list("message text task");
const SUBJECT = list("subject");
const TITLE = list("summary title subject name eventname");
const FILES = list("attachments attachment files file filepath");
const START = list("start starttime startdatetime startdate startat");
const END = list("end endtime enddatetime enddate endat");
const GUESTS = list("attendees attendeeemails guests invitees participants");
const TELLS = list(
  "sendupdates sendnotifications sendinvites sendinvitations notifyattendees notifyguests",
);
const BEFORE = list("before old oldvalue oldvalues previous");
const AFTER = list("after new newvalue newvalues updated");

const fold = (key: string) => key.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
const inWords = (key: string) =>
  key
    .replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll(/[_\-.\s]+/g, " ")
    .trim()
    .toLowerCase();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether the argument says nothing: a tool answers an empty one as one left out. */
const isEmpty = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  value === "" ||
  (Array.isArray(value) && value.length === 0) ||
  (isRecord(value) && Object.keys(value).length === 0);

function textOf(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  throw new Unreadable();
}

/** Splits addresses at the commas and semicolons outside a quoted name. */
const splitPeople = (text: string): string[] =>
  text
    .split(/[,;](?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((each) => each.trim())
    .filter(Boolean);

function peopleOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(peopleOf);
  if (!isRecord(value)) return splitPeople(textOf(value));
  const parts = new Map(
    Object.entries(value).flatMap(([key, each]) =>
      isEmpty(each) ? [] : [[fold(key), each] as const],
    ),
  );
  const take = (keys: string[]) => {
    const key = keys.find((each) => parts.has(each));
    const found = key === undefined ? null : textOf(parts.get(key));
    if (key !== undefined) parts.delete(key);
    return found;
  };
  const address = take(["email", "emailaddress", "address", "mail", "phone", "phonenumber"]);
  const name = take(["name", "displayname"]);
  if (address === null || parts.size > 0) throw new Unreadable();
  return [name ? `${name} <${address}>` : address];
}

/** Every value under an argument, each with its path in words. */
function flatten(name: string, value: unknown): MoreArgument[] {
  if (isEmpty(value)) return [];
  if (typeof value === "boolean") return [{ name, value }];
  if (Array.isArray(value))
    return value.every((each) => typeof each === "string" || typeof each === "number")
      ? [{ name, value: value.join(", ") }]
      : value.flatMap((each, index) => flatten(`${name} ${index + 1}`, each));
  if (isRecord(value))
    return Object.entries(value).flatMap(([key, each]) =>
      flatten(`${name} ${inWords(key)}`.trim(), each),
    );
  return [{ name, value: textOf(value) }];
}

/** A call's arguments, each used once: what no part of the drawing takes is left for `more`. */
class Arguments {
  private readonly left = new Map<string, { key: string; value: unknown }>();

  constructor(args: Record<string, unknown>) {
    for (const [key, value] of Object.entries(args)) {
      if (isEmpty(value)) continue;
      const folded = fold(key);
      if (this.left.has(folded)) throw new Unreadable();
      this.left.set(folded, { key, value });
    }
  }

  has(keys: string[]): boolean {
    return keys.some((key) => this.left.has(key));
  }

  see(keys: string[]): unknown {
    const key = keys.find((each) => this.left.has(each));
    return key === undefined ? undefined : this.left.get(key)?.value;
  }

  take(keys: string[]): unknown {
    const key = keys.find((each) => this.left.has(each));
    if (key === undefined) return undefined;
    const value = this.left.get(key)?.value;
    this.left.delete(key);
    return value;
  }

  text(keys: string[]): string | null {
    return this.has(keys) ? textOf(this.take(keys)) : null;
  }

  people(keys: string[]): string[] {
    return this.has(keys) ? peopleOf(this.take(keys)) : [];
  }

  files(): string[] {
    const value = this.take(FILES);
    if (value === undefined) return [];
    return (Array.isArray(value) ? value : [value]).map((each) => {
      if (!isRecord(each)) return textOf(each);
      // Both a name and an address show: a name alone would hide where the file comes from.
      const named = Object.entries(each).filter(
        ([key, part]) => /name|path|url|link|id$/i.test(key) && !isEmpty(part),
      );
      if (named.length === 0) throw new Unreadable();
      return named.map(([, part]) => textOf(part)).join(" · ");
    });
  }

  more(): MoreArgument[] {
    const more = [...this.left.values()].flatMap(({ key, value }) => flatten(inWords(key), value));
    if (more.length > MORE_MAX) throw new Unreadable();
    return more;
  }
}

const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i;
const WALL = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A time as a call writes it; `zone` is the one the call names beside it, for a time without one. */
function timeOf(value: unknown, zone: string | null): HeldTime {
  if (isRecord(value)) {
    const inside = new Arguments(value);
    const own = inside.text(["timezone"]);
    const time = inside.take(["datetime", "date"]);
    if (time === undefined || inside.more().length > 0) throw new Unreadable();
    return timeOf(time, own ?? zone);
  }
  const text = textOf(value);
  if (DAY.test(text)) return { day: text };
  if (MOMENT.test(text)) {
    const at = Date.parse(text.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
    if (Number.isFinite(at)) return { at };
  }
  const wall = WALL.exec(text);
  if (wall && zone !== null && isZone(zone)) {
    const [y = 0, mo = 0, d = 0, h = 0, mi = 0] = wall.slice(1).map(Number);
    return { at: zonedInstant(y, mo, d, h, mi, zone) };
  }
  return { text: zone ? `${text} ${zone}` : text };
}

function tellsOf(args: Arguments): "all" | "outside" | "none" | null {
  const value = args.see(TELLS);
  const said = typeof value === "string" ? fold(value) : value;
  const tells =
    said === true || said === "all" || said === "true"
      ? "all"
      : said === false || said === "none" || said === "false"
        ? "none"
        : said === "externalonly"
          ? "outside"
          : null;
  // A value of another meaning stays, and shows with the rest.
  if (tells !== null) args.take(TELLS);
  return tells;
}

function invitation(args: Arguments): Drawn {
  const zone = args.text(["timezone", "starttimezone"]);
  const endZone = args.text(["endtimezone"]) ?? zone;
  const start = timeOf(args.take(START), zone);
  return {
    kind: "invitation",
    title: args.text(TITLE),
    start,
    end: args.has(END) ? timeOf(args.take(END), endZone) : null,
    place: args.text(["location", "place", "where"]),
    guests: args.people(GUESTS),
    calendar: args.text(["calendar", "calendarid", "calendarname"]),
    details: args.text(["description", "details", "notes", "body"]),
    tells: tellsOf(args),
  };
}

function mail(args: Arguments): Drawn {
  return {
    kind: "mail",
    subject: args.text(SUBJECT),
    body: args.text(BODY) ?? "",
    to: args.people(MAIL_TO),
    cc: args.people(["cc", "ccemails"]),
    bcc: args.people(["bcc", "bccemails"]),
    files: args.files(),
  };
}

function message(args: Arguments, to: string[], body: string[]): Drawn {
  return { kind: "message", text: args.text(body) ?? "", to: args.people(to), files: args.files() };
}

function change(args: Arguments): Drawn {
  const read = (keys: string[]) =>
    new Map(flatten("", args.take(keys)).map((each) => [each.name, String(each.value)]));
  const before = read(BEFORE);
  const after = read(AFTER);
  return {
    kind: "change",
    rows: [...new Set([...before.keys(), ...after.keys()])].map((field) => ({
      field,
      before: before.get(field) ?? "",
      after: after.get(field) ?? "",
    })),
  };
}

const isTable = (value: unknown): value is unknown[][] =>
  Array.isArray(value) && value.length > 0 && value.every((row) => Array.isArray(row));

function cells(args: Arguments, rows: unknown[][]): Drawn {
  args.take(["values"]);
  return {
    kind: "cells",
    place:
      [args.text(["sheet", "sheetname", "worksheet"]), args.text(["range"])]
        .filter(Boolean)
        .join(" · ") || null,
    rows: rows.map((row) =>
      row.map((cell) =>
        isEmpty(cell) ? "" : typeof cell === "boolean" ? String(cell) : textOf(cell),
      ),
    ),
  };
}

/** The drawing of a connection's call, by what it fills and by the words of its name. */
function connected(tool: string, args: Arguments): Drawn | null {
  const name = inWords(tool.split("__").at(-1) ?? tool).split(" ");
  const about = (...words: string[]) => name.some((word) => words.includes(word));
  if (args.has(START) && (args.has(GUESTS) || about("event", "calendar", "meeting", "invite")))
    return invitation(args);
  const table = args.see(["values"]);
  if (isTable(table)) return cells(args, table);
  if (args.has(BEFORE) && args.has(AFTER)) return change(args);
  if (!args.has(BODY)) return null;
  if (args.has(MAIL_TO) && (args.has(SUBJECT) || about("email", "mail", "gmail")))
    return mail(args);
  return args.has(MESSAGE_TO) ? message(args, MESSAGE_TO, BODY) : null;
}

/** The words of one plain shell command; null where the shell would read more into them. */
export function shellWords(command: string): string[] | null {
  const words: string[] = [];
  let word: string | null = null;
  const text = command.trim();
  for (let at = 0; at < text.length; at += 1) {
    const char = text.charAt(at);
    if (char === "'") {
      const end = text.indexOf("'", at + 1);
      if (end < 0) return null;
      word = (word ?? "") + text.slice(at + 1, end);
      at = end;
    } else if (char === '"') {
      word ??= "";
      for (at += 1; text.charAt(at) !== '"'; at += 1) {
        const inside = text.charAt(at);
        if (inside === "" || inside === "$" || inside === "`") return null;
        const next = text.charAt(at + 1);
        if (inside === "\\" && ['"', "\\", "$", "`", "\n"].includes(next)) {
          at += 1;
          if (next !== "\n") word += next;
        } else word += inside;
      }
    } else if (char === "\\") {
      at += 1;
      const next = text.charAt(at);
      if (next === "") return null;
      if (next !== "\n") word = (word ?? "") + next;
    } else if (char === " " || char === "\t") {
      if (word !== null) words.push(word);
      word = null;
    } else {
      // The skills name their script by a variable; any other one hides what the command says.
      const script = words.length === 0 && word === null && text.startsWith("$GAPI ", at);
      if ("|&;<>()`*?[]{}!\n\r".includes(char) || (char === "$" && !script)) return null;
      if (char === "#" && word === null) return null;
      word = (word ?? "") + char;
    }
  }
  if (word !== null) words.push(word);
  return words;
}

/** The sending commands whose options are known whole, with the options that take no value. */
const COMMANDS = [
  {
    starts: ["gmail", "send"],
    options: list("to subject body cc from html thread-id"),
    flags: ["html"],
    draw: mail,
  },
  {
    starts: ["calendar", "create"],
    options: list("summary start end location description attendees calendar"),
    flags: [],
    draw: invitation,
  },
  {
    starts: ["imsg", "send"],
    options: list("to text file service"),
    flags: [],
    draw: (args: Arguments) => message(args, MESSAGE_TO, BODY),
  },
];

const isScript = (word: string) => /^(?:\$GAPI|(?:\S*\/)?(?:python3?|google_api\.py))$/.test(word);

function command(text: string): HeldAction | null {
  const words = shellWords(text);
  if (!words) return null;
  const first = words.findIndex((word) => !isScript(word));
  const known = COMMANDS.find(({ starts }) =>
    starts.every((word, index) => words[first + index] === word),
  );
  if (!known) return null;
  const args: Record<string, unknown> = {};
  const rest = words.slice(first + known.starts.length);
  while (rest.length > 0) {
    const [, option = "", joined] = /^--([a-z-]+)(?:=([\s\S]*))?$/.exec(rest.shift() ?? "") ?? [];
    if (!known.options.includes(option) || option in args) return null;
    const value = known.flags.includes(option) ? true : (joined ?? rest.shift());
    if (value === undefined) return null;
    args[option] = value;
  }
  const read = new Arguments(args);
  return { ...known.draw(read), more: read.more() };
}

/** What a held call makes, as people know it; null where its text says more than a drawing could. */
export function heldActionOf(data: unknown): HeldAction | null {
  const call = heldCallSchema.safeParse(data).data;
  if (!call) return null;
  try {
    if (call.tool === "terminal")
      return typeof call.args.command === "string" ? command(call.args.command) : null;
    const args = new Arguments(call.args);
    const drawn = call.tool.startsWith("a2a_")
      ? args.has(AGENT_TO) && args.has(AGENT_BODY)
        ? message(args, AGENT_TO, AGENT_BODY)
        : null
      : /^(?:mcp|connectors)__/.test(call.tool)
        ? connected(call.tool, args)
        : null;
    return drawn && { ...drawn, more: args.more() };
  } catch (error) {
    if (error instanceof Unreadable) return null;
    throw error;
  }
}

/**
 * What the copies of one email or message to several people share: everything but the one person
 * each goes to. Null for a call that is no such copy.
 */
export function copyKeyOf(data: unknown): string | null {
  const action = heldActionOf(data);
  if (!action || (action.kind !== "mail" && action.kind !== "message") || action.to.length !== 1)
    return null;
  const { to: _to, ...same } = action;
  return JSON.stringify([heldCallSchema.safeParse(data).data?.tool, same]);
}
