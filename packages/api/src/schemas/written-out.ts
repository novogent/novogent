/**
 * Characters that draw as nothing, or turn the line around: format characters, stray controls and
 * everything Unicode ignores by default, such as tags and variation selectors. The joiner and the
 * picture selector inside an emoji stay, because they are part of what shows.
 */
const UNSEEN =
  /(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}])[\uFE0E\uFE0F](?!\u20E3)|(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D|\u200D(?!\p{Extended_Pictographic})|(?![\uFE0E\uFE0F\u200D])[\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]|\r(?!\n)|[^\P{Cc}\t\n\r]/gu;

const escaped = (char: string) =>
  Array.from(
    { length: char.length },
    (_, at) => `\\u${char.charCodeAt(at).toString(16).padStart(4, "0")}`,
  ).join("");

/**
 * Text somebody else wrote, as a person reads it before a Bot follows or runs it: each character
 * they could not see is written out (`\u200b`), because a Bot reads those too. For showing only.
 */
export const writtenOut = (text: string): string => text.replace(UNSEEN, escaped);
