// The conditions on a webhook's calls are Hermes's own route `filters` (user-guide/messaging/
// webhooks.md): every one has to hold, and Hermes checks them after the signature. Hermes says that
// a call was filtered, not by which filter, so each condition is one regular expression that Python
// and JavaScript read alike, and the same text is matched here once more to name the one that failed.

/** One condition: the words a field, or the whole call, has, is or has not. */
export interface HookRule {
  /** The field's path in the call, such as `issue.title`; without one, anywhere in the call. */
  field?: string | undefined;
  test: "has" | "is" | "not";
  /** Any one of them is enough, for `not` none may be there. */
  values: readonly string[];
}

/** A field's path as a condition may name it. */
export const FIELD_PATH = /^[\w-]{1,64}(?:\.[\w-]{1,64}){0,9}$/;
/** What Hermes reads beside the call under these names; a field of the call goes in by its full path. */
const TAKEN = new Set(["payload", "event", "event_type", "headers"]);

const units = (text: string) => Array.from({ length: text.length }, (_, at) => text.charCodeAt(at));
/** A character as Hermes's `json.dumps` writes one outside ASCII. */
const escaped = (text: string) =>
  units(text)
    .map((unit) => `\\\\u${unit.toString(16).padStart(4, "0")}`)
    .join("");
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

function character(char: string): string {
  if (char === '"') return '\\\\?"';
  if (char === "\\") return "\\\\{1,2}";
  // Turkish has both an i with and one without a dot, whose capitals no ignore-case flag pairs up.
  const forms = /[iıİ]/i.test(char)
    ? ["i", "I", "ı", "İ"]
    : [...new Set([char, char.toLowerCase(), char.toUpperCase()])];
  if (forms.every((form) => /^[\x20-\x7e]$/.test(form))) return literal(char);
  return `(?:${forms
    .flatMap((form) => (/^[\x20-\x7e]*$/.test(form) ? [form] : [form, escaped(form)]))
    .join("|")})`;
}

const words = (value: string) =>
  value
    .trim()
    .split(/\s+/)
    .map((word) => [...word.normalize("NFC")].map(character).join(""))
    .join("\\s+");

function pattern({ field, test, values }: HookRule): string {
  const any = `(?:${values.map(words).join("|")})`;
  return test === "is" && field !== undefined ? `^\\s*${any}\\s*$` : any;
}

const place = ({ field }: HookRule): string =>
  field === undefined
    ? "payload"
    : TAKEN.has(field.split(".")[0] ?? "")
      ? `payload.${field}`
      : field;

/** The conditions as Hermes's route keeps them. */
export function toFilters(rules: readonly HookRule[]): Record<string, unknown>[] {
  return rules.map((rule) => {
    const filter = { field: place(rule), regex: `(?i)${pattern(rule)}` };
    return rule.test === "not" ? { not: filter } : filter;
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What a filter's field reads in a call, as Hermes resolves it; undefined where nothing is there. */
function read(call: Record<string, unknown>, path: string): unknown {
  const parts = path.split(".");
  let value: unknown = call;
  if (parts[0] === "payload") {
    value = "payload" in call ? call.payload : call;
    parts.shift();
  }
  for (const part of parts) {
    if (Array.isArray(value) && /^\d+$/.test(part)) value = value[Number(part)];
    else if (isRecord(value) && Object.hasOwn(value, part)) value = value[part];
    else return undefined;
    if (value === undefined) return undefined;
  }
  return value;
}

/** The place in `rules` of the first one the call does not meet, or null when it meets them all. */
export function failedRule(
  rules: readonly HookRule[],
  call: Record<string, unknown>,
): number | null {
  const at = rules.findIndex((rule) => {
    const value = read(call, place(rule));
    const text =
      value === null ? "None" : typeof value === "object" ? JSON.stringify(value) : String(value);
    const found = value !== undefined && new RegExp(pattern(rule), "i").test(text);
    return rule.test === "not" ? found : !found;
  });
  return at < 0 ? null : at;
}
