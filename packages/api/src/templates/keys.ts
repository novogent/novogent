import { templates } from "@novogent/hermes";

// Keys and passwords in a template's text. A real one never enters or leaves with a template; what
// only looks like one ("password: ask Ayla") is a question for the owner who shares it.

/**
 * Shapes only a credential has. A stranger's template is read with them, and a long run is tried
 * again after every hyphen, so a try that can fail looks only so far ahead.
 */
const REAL = [
  /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY-----(?:\r?\n[A-Za-z0-9+/=]{16,})*(?:\r?\n-----END [A-Z0-9 ]{0,40}PRIVATE KEY-----)?/gi,
  new RegExp(templates.PRIVATE_KEY.source, "gi"),
  /\b(?:(?:sk|pk|rk|whsec|ntn|shpat|npm|hf|gsk|xai|glpat|github_pat|gh[opusr]|xox[abeoprs])[-_](?=[\w-]{0,200}\d)[\w-]{16,}|(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[\w-]{30,}|ya29\.[\w-]{20,}|eyJ[\w-]{10,2000}\.[\w-]{10,}[\w.-]*)/g,
  // The password inside an address.
  /(?<=:\/\/[^\s/:@]{1,100}:)[^\s/@]{1,200}(?=@)/g,
];

const LABEL =
  "(?:api[-_ ]?key|token|password|passwd|passphrase|passcode|parola|şifre|secret|credentials?|" +
  "authorization|cookie|signature|private[-_ ]?key|session[-_ ]?id)";
/** A value after its name, up to the end of its sentence or its quotes. */
const NAMED = [
  new RegExp(`${LABEL}\\\\?["'\`]?[ \\t]*[:=][ \\t]*(?:bearer[ \\t]+)?\\\\?["'\`]?`, "giu"),
  /[?&](?:key|sig|code|token)=/gi,
  /\bbearer[ \t]+|--(?:password|token|secret|api-key)[ \t=]+/gi,
];
const VALUE = /^[^\s"'`\\][^\n"'`\\]{0,80}/;
/** A placeholder, a mark, or code that names a value without holding it. */
const EMPTY =
  /^(?:null|none|true|false|undefined|str(?:ing)?\b|os\.|process\.|self\.|[\w.]+\(|[<{[($%*•]|your[ _-]|\.\.\.|…)/i;

/** Long, with letters and digits and no spaces: a value a person did not write as words. */
const random = (word: string) =>
  /^[\w+/=.~-]{16,}$/.test(word) && /\d/.test(word) && /[A-Za-z]/.test(word);

export interface KeySpan {
  start: number;
  end: number;
}

/** Where a text holds a real key, and where it holds something that may be one. */
export function keysIn(text: string): { real: KeySpan[]; looks: KeySpan[] } {
  const found: (KeySpan & { real: boolean })[] = [];
  const add = (real: boolean, start: number, end: number) => found.push({ start, end, real });
  for (const pattern of REAL)
    for (const match of text.matchAll(pattern))
      add(true, match.index, match.index + match[0].length);
  for (const pattern of NAMED)
    for (const match of text.matchAll(pattern)) {
      const start = match.index + match[0].length;
      const value = VALUE.exec(text.slice(start, start + 200))?.[0];
      if (!value || EMPTY.test(value)) continue;
      const word = (/^[^\s,;&]+/.exec(value)?.[0] ?? "").replace(/[.!?)]+$/, "");
      if (random(word)) add(true, start, start + word.length);
      // "A bearer of news" is prose; only a random word after it is a key.
      else if (!/^bearer/i.test(match[0])) {
        const said = (/^.*?(?=[.!?](?:\s|$)|$)/.exec(value)?.[0] ?? value).trimEnd();
        if (said) add(false, start, start + said.length);
      }
    }
  const apart = (spans: readonly KeySpan[]) => {
    const kept: KeySpan[] = [];
    for (const { start, end } of spans.toSorted((a, b) => a.start - b.start || b.end - a.end)) {
      const last = kept.at(-1);
      if (!last || start >= last.end) kept.push({ start, end });
      else last.end = Math.max(last.end, end);
    }
    return kept;
  };
  const real = apart(found.filter((span) => span.real));
  const spoken = apart(found.filter((span) => !span.real));
  let at = 0;
  const looks = spoken.filter(({ start, end }) => {
    while ((real[at]?.end ?? Infinity) <= start) at += 1;
    return (real[at]?.start ?? Infinity) >= end;
  });
  return { real, looks };
}

/** Whether a text holds a real key, which no template may carry. */
export const holdsKey = (text: string): boolean => keysIn(text).real.length > 0;
