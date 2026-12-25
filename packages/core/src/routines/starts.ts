import {
  startsWhenSchema,
  type StartKind,
  type StartsWhen,
} from "@novogent/api/schemas/routine-starts";
import { routineWatchSchema, type Routine } from "@novogent/api/schemas/routines";

// What starts a routine besides its time, as the new-routine and edit forms pick it: a ready start
// at a connected app, a watched page or a call of another service. The form keeps what was typed;
// here it becomes the API's fields and back.

/** `call` is a webhook, which the routine's own page sets up once the routine is there. */
export type StartChoice = StartKind | "page" | "call";

export interface StartDraft {
  kind: StartChoice;
  /** Senders and words as typed, with commas between them. */
  from: string;
  about: string;
  /** In plain words, what it has to be; empty for anything. */
  condition: string;
  moment: "new" | "soon";
  minutes: number;
  table: string;
  sheet: string;
  page: string;
  /** What a Bot set at another app, which the form keeps as it is besides its words and condition. */
  item: Extract<StartsWhen, { kind: "item" }> | null;
}

/** How long before an event a calendar start can come, in minutes. */
export const SOON_MINUTES = [15, 30, 60, 120, 1440] as const;

export const blankStart = (kind: StartChoice): StartDraft => ({
  kind,
  from: "",
  about: "",
  condition: "",
  moment: "new",
  minutes: 60,
  table: "",
  sheet: "",
  page: "",
  item: null,
});

const listed = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((word) => word.trim())
      .filter(Boolean),
  ),
];

type Started = Pick<Routine, "startsWhen" | "watch">;

/** What starts the routine now, for its form; null for one that runs by its time alone. */
export function startDraft({ startsWhen, watch }: Started): StartDraft | null {
  if (startsWhen) {
    const draft = {
      ...blankStart(startsWhen.kind),
      about: startsWhen.about.join(", "),
      condition: startsWhen.condition ?? "",
    };
    switch (startsWhen.kind) {
      case "mail":
        return { ...draft, from: startsWhen.from.join(", ") };
      case "calendar":
        return { ...draft, moment: startsWhen.moment, minutes: startsWhen.minutes };
      case "row":
        return { ...draft, table: startsWhen.table, sheet: startsWhen.sheet ?? "" };
      case "item":
        return { ...draft, item: startsWhen };
    }
  }
  return watch ? { ...blankStart("page"), page: watch } : null;
}

const shapeOf = (draft: StartDraft) => {
  switch (draft.kind) {
    case "mail":
      return { kind: "mail", from: listed(draft.from) };
    case "calendar":
      return { kind: "calendar", moment: draft.moment, minutes: draft.minutes };
    case "row":
      return {
        kind: "row",
        table: draft.table,
        ...(draft.sheet.trim() ? { sheet: draft.sheet } : {}),
      };
    default:
      return draft.item;
  }
};

/**
 * The API's fields for a picked start, both null for a call; null while the form lacks something.
 * `perHour` keeps the hourly limit of the routine that is edited.
 */
export function startFields(
  draft: StartDraft,
  perHour?: number,
): { startsWhen: StartsWhen | null; watch: string | null } | null {
  if (draft.kind === "call") return { startsWhen: null, watch: null };
  if (draft.kind === "page") {
    const typed = draft.page.trim();
    const page = routineWatchSchema.safeParse(
      typed && !/^https?:\/\//i.test(typed) ? `https://${typed}` : typed,
    );
    return page.success ? { startsWhen: null, watch: page.data } : null;
  }
  const condition = draft.condition.trim();
  const start = startsWhenSchema.safeParse({
    ...shapeOf(draft),
    about: listed(draft.about),
    condition: condition || undefined,
    ...(perHour === undefined ? {} : { perHour }),
  });
  return start.success ? { startsWhen: start.data, watch: null } : null;
}

/** One line that is equal for two starts that look for the same. */
export const startKey = (start: StartsWhen | null | undefined): string => {
  const parsed = startsWhenSchema.safeParse(start);
  if (!parsed.success) return "";
  return JSON.stringify(
    Object.entries(parsed.data)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
};

export type StartWordKey =
  | "routines.starts.when.mail"
  | "routines.starts.when.mailFrom"
  | "routines.starts.when.calendarNew"
  | "routines.starts.when.calendarSoon"
  | "routines.starts.when.row"
  | "routines.starts.when.item"
  | "routines.starts.when.page"
  | "routines.starts.when.about";

/** What starts a routine as a sentence: "When new mail arrives from Kaya Ltd (only invoice)". */
export function describeStart(
  { startsWhen, watch }: Partial<Started>,
  say: (key: StartWordKey, values?: Record<string, string | number>) => string,
  either: (items: readonly string[]) => string,
): string | null {
  if (!startsWhen) {
    if (!watch) return null;
    // A phone's engine may lack `URL`'s parts, so the host is read from the text.
    const page = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(watch)?.[1] ?? watch;
    return say("routines.starts.when.page", { page });
  }
  const start = () => {
    switch (startsWhen.kind) {
      case "mail":
        return startsWhen.from.length
          ? say("routines.starts.when.mailFrom", { from: either(startsWhen.from) })
          : say("routines.starts.when.mail");
      case "calendar":
        return startsWhen.moment === "new"
          ? say("routines.starts.when.calendarNew")
          : say("routines.starts.when.calendarSoon", { count: startsWhen.minutes });
      case "row":
        return say("routines.starts.when.row");
      case "item":
        return say("routines.starts.when.item", { app: startsWhen.app.replace(/^mcp:/, "") });
    }
  };
  return startsWhen.about.length
    ? say("routines.starts.when.about", { start: start(), words: either(startsWhen.about) })
    : start();
}
