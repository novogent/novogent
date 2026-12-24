/**
 * What the menu bar's panel and the main process say to each other. Only the panel's preload knows
 * these channels; no page of a workspace has them.
 */
import type { AvatarLook } from "@novogent/avatar";

export const TRAY_CHANNELS = {
  state: "novogent-tray:state",
  changed: "novogent-tray:changed",
  drawn: "novogent-tray:drawn",
  press: "novogent-tray:press",
} as const;

/** What a press in the panel asks for; the main process looks up everything else itself. */
export type TrayPress =
  | { kind: "bot"; workspace: string; bot: string }
  | { kind: "open"; workspace: string | null }
  | { kind: "quick-chat" | "computer" | "stop-work" | "unlock" | "quit" | "close" };

export interface TrayBot {
  id: string;
  name: string;
  /** What it needs or its last line; empty when it has none. */
  line: string;
  waiting: boolean;
  /** Its drawn look, or null when its page told none and the id decides. */
  look: AvatarLook | null;
  hue: number | null;
  /** The picture it wears instead, as a data URL, once it is read. */
  picture: string | null;
}

export interface TrayWorkspace {
  id: string;
  /** The name its page reports, else its host. */
  name: string;
  /** Beside a name only: it is what tells two workspaces of one name apart. */
  host: string | null;
  hue: number | null;
  colour: string | null;
  logo: string | null;
  bots: TrayBot[];
  /** How many more Bots wait there than the panel lists. */
  more: number;
}

export interface TrayPanelState {
  language: string;
  /** The words the panel draws, in the person's language. */
  strings: Record<string, string>;
  /** Locked, it names nobody and lists no workspace. */
  locked: boolean;
  /** Null while no Bot runs a command on this computer. */
  working: string | null;
  workspaces: TrayWorkspace[];
  quickChat: { label: string; keys: string } | null;
  computer: boolean;
}
