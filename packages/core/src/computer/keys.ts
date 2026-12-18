/**
 * Keys for a Bot's computer, as X keysyms: what a pressed key means (`KeyboardEvent.key` on the
 * web), and what to press to type a piece of text from a phone's on-screen keyboard.
 */

const NAMED: Record<string, number> = {
  Backspace: 0xff08,
  Tab: 0xff09,
  Enter: 0xff0d,
  Escape: 0xff1b,
  Delete: 0xffff,
  Home: 0xff50,
  ArrowLeft: 0xff51,
  ArrowUp: 0xff52,
  ArrowRight: 0xff53,
  ArrowDown: 0xff54,
  PageUp: 0xff55,
  PageDown: 0xff56,
  End: 0xff57,
  Insert: 0xff63,
  ContextMenu: 0xff67,
  CapsLock: 0xffe5,
  NumLock: 0xff7f,
  ScrollLock: 0xff14,
  Pause: 0xff13,
  PrintScreen: 0xff61,
};

/** Modifiers by the side the key sits on (`KeyboardEvent.code`). */
const MODIFIERS: Record<string, number> = {
  ShiftLeft: 0xffe1,
  ShiftRight: 0xffe2,
  ControlLeft: 0xffe3,
  ControlRight: 0xffe4,
  AltLeft: 0xffe9,
  AltRight: 0xfe03,
  MetaLeft: 0xffeb,
  MetaRight: 0xffec,
};
const MODIFIER_KEYS: Record<string, number> = {
  Shift: 0xffe1,
  Control: 0xffe3,
  Alt: 0xffe9,
  AltGraph: 0xfe03,
  Meta: 0xffeb,
};

export const KEYSYM = {
  backspace: 0xff08,
  enter: 0xff0d,
  control: 0xffe3,
  v: 0x76,
} as const;

/** A character's keysym: Latin-1 as itself, the rest of Unicode as 0x1000000 plus its code point. */
export function keysymOfCharacter(character: string): number {
  if (character === "\n") return KEYSYM.enter;
  const code = character.codePointAt(0) ?? 0;
  return code < 0x100 ? code : 0x1000000 + code;
}

/**
 * The keysym for a key event, or null for keys the screen has no use for (a dead key while it
 * composes, an unidentified key).
 */
export function keysymOfKey(key: string, code: string): number | null {
  if (MODIFIERS[code] !== undefined) return MODIFIERS[code] ?? null;
  if (MODIFIER_KEYS[key] !== undefined) return MODIFIER_KEYS[key] ?? null;
  const named = NAMED[key];
  if (named !== undefined) return named;
  const f = /^F([1-9]|1[0-2])$/.exec(key);
  if (f) return 0xffbe + Number(f[1]) - 1;
  if (key === "Dead" || key === "Unidentified" || key === "Process") return null;
  return Array.from(key).length === 1 ? keysymOfCharacter(key) : null;
}

/**
 * What a phone keyboard's field changed from `before` to `after` means as presses: Backspace for
 * each character that went, then each new character. It covers autocorrect and dictation, which
 * replace text rather than add a key at a time.
 */
export function typedBetween(before: string, after: string): number[] {
  const was = Array.from(before);
  const now = Array.from(after);
  let same = 0;
  while (same < was.length && same < now.length && was[same] === now[same]) same++;
  return [
    ...Array.from({ length: was.length - same }, () => KEYSYM.backspace),
    ...now.slice(same).map(keysymOfCharacter),
  ];
}
