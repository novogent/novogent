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

/** One character as matching sees it; may be empty (a lone accent) or longer (ß, İ). */
function fold(char: string): string {
  if (QUOTES[char]) return QUOTES[char];
  if (/\s/.test(char)) return " ";
  return char.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en").replace(/ı/g, "i");
}

/** The folded text and, for each folded character, the index of the original character it came from. */
export function foldText(text: string): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    const out = fold(char);
    for (let i = 0; i < out.length; i++) origin.push(index);
    folded += out;
    index += char.length;
  }
  origin.push(text.length);
  return { folded, origin };
}
