// Here rather than in `packages/core`, because the server matches topic titles by the same rule
// and `packages/core` already imports from this package.

const QUOTES: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "‚": "'",
  "‛": "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "«": '"',
  "»": '"',
};

/** Letters people type for one another that no accent rule joins. */
const LETTERS: Record<string, string> = {
  ı: "i",
  ß: "ss",
  ł: "l",
  đ: "d",
  ø: "o",
  ɓ: "b",
  ɗ: "d",
  ƙ: "k",
  ƴ: "y",
  // Arabic, Persian and Urdu keyboards write one letter with different characters.
  ة: "ه",
  ى: "ي",
  ی: "ي",
  ک: "ك",
  ہ: "ه",
  "\u0640": "",
};

/** Zero in the other scripts a keyboard may type digits in: Arabic, Persian, Devanagari. */
const ZEROS = [0x660, 0x6f0, 0x966];

/** The text with every digit written as 0 to 9, for a number to be read from it. */
export const latinDigits = (text: string): string =>
  text.replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (ZEROS.find((zero) => code >= zero && code < zero + 10) ?? code));
  });

/**
 * Accents, Arabic vowel signs and Hebrew points, and the half-space of Persian, which people leave out.
 * A vowel sign of Hindi or a voicing mark of Japanese makes another letter, so those stay.
 */
const ACCENTS = /[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670\u200c]/g;

/** One character as matching sees it; may be empty (a lone accent) or longer (ß, İ). */
function fold(char: string): string {
  if (QUOTES[char]) return QUOTES[char];
  if (/\s/.test(char)) return " ";
  const plain = char.normalize("NFD").replace(ACCENTS, "").normalize("NFC");
  // A capital İ leaves its dot behind when it turns small.
  const small = plain.toLocaleLowerCase("en").replace(ACCENTS, "");
  return LETTERS[small] ?? latinDigits(small);
}

/**
 * What each character folded to. On Android one `normalize` takes about 0.1 ms, so a chat folded
 * letter by letter froze the phone for seconds; a language's characters are few and come back.
 */
const seen = new Map<string, string>();
const SEEN_MOST = 20_000;

function foldOnce(char: string): string {
  const known = seen.get(char);
  if (known !== undefined) return known;
  const out = fold(char);
  if (seen.size < SEEN_MOST) seen.set(char, out);
  return out;
}

/** The folded text and, for each folded character, the index of the original character it came from. */
export function foldText(text: string): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    const out = foldOnce(char);
    for (let i = 0; i < out.length; i++) origin.push(index);
    folded += out;
    index += char.length;
  }
  origin.push(text.length);
  return { folded, origin };
}
