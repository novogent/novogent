/**
 * Keyboard shortcuts, for devices with a keyboard. A combination is written once ("mod+k") and
 * shown per platform: ⌘ on Apple devices, Ctrl elsewhere. The help sheet lists every group.
 */

/** Something a shortcut does, named for the help sheet's words. */
export type ShortcutAction =
  | "palette"
  | "newBot"
  | "previousBot"
  | "nextBot"
  | "botByNumber"
  | "shortcuts"
  | "foldList"
  | "foldRail"
  | "hideColumns"
  | "close"
  | "send"
  | "newLine"
  | "slash"
  | "find"
  | "findPrevious"
  | "findNext"
  | "stopReply"
  | "redirect"
  | "steer"
  | "queue"
  | "move"
  | "open";

export interface ShortcutGroup {
  id: "anywhere" | "chat" | "palette";
  /** `keys` are alternatives; each is one combination, or a pair of keys (`up down`). */
  items: readonly { action: ShortcutAction; keys: readonly string[] }[];
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    id: "anywhere",
    items: [
      { action: "palette", keys: ["mod+k"] },
      { action: "newBot", keys: ["mod+n"] },
      { action: "previousBot", keys: ["alt+up"] },
      { action: "nextBot", keys: ["alt+down"] },
      { action: "botByNumber", keys: ["mod+1…9"] },
      { action: "shortcuts", keys: ["mod+/"] },
      { action: "foldList", keys: ["mod+b"] },
      { action: "foldRail", keys: ["mod+shift+b"] },
      { action: "hideColumns", keys: ["mod+."] },
      { action: "close", keys: ["esc"] },
    ],
  },
  {
    id: "chat",
    items: [
      { action: "send", keys: ["enter"] },
      { action: "newLine", keys: ["shift+enter"] },
      { action: "slash", keys: ["/"] },
      { action: "find", keys: ["mod+f"] },
      { action: "findPrevious", keys: ["enter", "mod+g"] },
      { action: "findNext", keys: ["shift+enter", "mod+shift+g"] },
      { action: "stopReply", keys: ["esc"] },
      { action: "redirect", keys: ["mod+enter"] },
      { action: "steer", keys: ["mod+shift+enter"] },
      { action: "queue", keys: ["alt+enter"] },
    ],
  },
  {
    id: "palette",
    items: [
      { action: "move", keys: ["up down"] },
      { action: "open", keys: ["enter"] },
      { action: "close", keys: ["esc"] },
    ],
  },
];

/** The combination each app-wide shortcut answers to. */
export const SHORTCUT_KEYS = {
  palette: "mod+k",
  newBot: "mod+n",
  shortcuts: "mod+/",
  foldList: "mod+b",
  foldRail: "mod+shift+b",
  hideColumns: "mod+.",
} as const;

/** Whether the platform string a browser or phone reports is an Apple one, which uses ⌘. */
export function isApplePlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** A key's spoken name, for the client's words; null where the cap reads as itself (a letter). */
export type KeyName =
  | "command"
  | "control"
  | "option"
  | "alt"
  | "shift"
  | "enter"
  | "escape"
  | "up"
  | "down";

export interface KeyCap {
  /** What the cap shows: ⌘, Ctrl, ↵, K. */
  label: string;
  name: KeyName | null;
}

const CAPS: Record<string, [apple: KeyCap, other: KeyCap]> = {
  mod: [
    { label: "⌘", name: "command" },
    { label: "Ctrl", name: "control" },
  ],
  alt: [
    { label: "⌥", name: "option" },
    { label: "Alt", name: "alt" },
  ],
  shift: [
    { label: "⇧", name: "shift" },
    { label: "Shift", name: "shift" },
  ],
  enter: [
    { label: "↵", name: "enter" },
    { label: "Enter", name: "enter" },
  ],
  esc: [
    { label: "esc", name: "escape" },
    { label: "Esc", name: "escape" },
  ],
  up: [
    { label: "↑", name: "up" },
    { label: "↑", name: "up" },
  ],
  down: [
    { label: "↓", name: "down" },
    { label: "↓", name: "down" },
  ],
};

/** "mod+shift+g" as caps: ⌘ ⇧ G on Apple devices, Ctrl Shift G elsewhere. */
export function keyCaps(combo: string, apple: boolean): KeyCap[] {
  return combo
    .split(/[+ ]/)
    .filter(Boolean)
    .map((key) => CAPS[key]?.[apple ? 0 : 1] ?? { label: key.toUpperCase(), name: null });
}

/** One line for a tooltip: "⌘K" on Apple devices, "Ctrl+K" elsewhere. */
export function keyHint(combo: string, apple: boolean): string {
  return keyCaps(combo, apple)
    .map((cap) => cap.label)
    .join(apple ? "" : "+");
}

/** The parts of a key press the app-wide shortcuts read. */
export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  /** AltGr, which some keyboards need for ordinary characters; it is never a shortcut. */
  altGraph: boolean;
}

/**
 * The app-wide shortcut a key press asks for, or null. Each one holds a modifier, so it never
 * takes a character from a text field: they work while typing too.
 */
export function appShortcut(press: KeyPress, apple: boolean): keyof typeof SHORTCUT_KEYS | null {
  const mod = apple ? press.metaKey && !press.ctrlKey : press.ctrlKey && !press.metaKey;
  if (!mod || press.altKey || press.altGraph) return null;
  const key = press.key.toLowerCase();
  if (key === "k" && !press.shiftKey) return "palette";
  if (key === "n" && !press.shiftKey) return "newBot";
  if (key === "b") return press.shiftKey ? "foldRail" : "foldList";
  if (key === "." && !press.shiftKey) return "hideColumns";
  // Some layouts type "/" with Shift (Shift+7 on a German keyboard).
  if (key === "/") return "shortcuts";
  return null;
}

/**
 * The place in the sidebar's order (1 to 9) a ⌘/Ctrl+digit press goes to, or null. Shift stays
 * out, since some layouts type a digit with it.
 */
export function botNumber(press: KeyPress, apple: boolean): number | null {
  const mod = apple ? press.metaKey && !press.ctrlKey : press.ctrlKey && !press.metaKey;
  if (!mod || press.altKey || press.altGraph || press.shiftKey) return null;
  return /^[1-9]$/.test(press.key) ? Number(press.key) : null;
}
