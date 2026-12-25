import { listsDevice, noteOpeningOf, type RosterState } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { closeSheets } from "@novogent/ui-native/open-sheets";
import { useEffect, useSyncExternalStore } from "react";

import { backTo, type Path } from "@/lib/go";
import { useSession } from "@/lib/session";
import { chooseWorkspace, knownWorkspace } from "@/lib/workspaces";

import { keptPush } from "./push-store";

/** A pressed note as the phone hands it over; `workspace` is missing on one the phone did not make. */
export type PressedNote = Record<string, unknown>;

let pressed: PressedNote | null = null;
const listeners = new Set<() => void>();

function put(next: PressedNote | null) {
  pressed = next;
  for (const listener of listeners) listener();
}

/** Takes a press up, whatever the app shows: its workspace opens first, then its page. */
export function openNote(note: PressedNote): void {
  if (typeof note.workspace === "string" && knownWorkspace(note.workspace))
    chooseWorkspace(note.workspace);
  put(note);
}

/** The Bot whose pages an address is one of. */
const botOf = (href: string) => /^\/bots\/([^/?]+)/.exec(href)?.[1];

/**
 * Opens what a pressed note is about in the workspace it came from, or says that it is gone: the
 * Bot, the workspace or this phone's sign-in may have ended since the note arrived.
 */
export function useNoteOpening(roster: RosterState, onOpen: () => void): void {
  const { client, workspace } = useSession();
  const { tell } = useApi();
  const { t } = useTranslation();
  const note = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => pressed,
  );
  const settled = roster.status !== "loading";
  const { id } = workspace;
  useEffect(() => {
    if (!note || !settled) return;
    const from = note.workspace ?? id;
    // The workspace it came from is about to take this one's place.
    if (typeof from === "string" && from !== id && knownWorkspace(from)) return;
    put(null);
    const opening = noteOpeningOf(note);
    if (!opening) return;
    const { href, device } = opening;
    const bot = botOf(href);
    const gone = () => tell({ text: t("phone.push.gone") });
    if (from !== id || (bot && !roster.rows.some((row) => row.id === bot))) return gone();
    if (device && device !== keptPush(id).device) return gone();
    const open = async () => {
      onOpen();
      await closeSheets();
      backTo(href as Path);
    };
    if (!device) return void open();
    // Without an answer the page opens all the same: the phone knows the sign-up as its own.
    void listsDevice(client, device)
      .catch(() => true)
      .then((listed) => {
        if (keptPush(id).device !== device) return;
        if (listed) void open();
        else gone();
      });
  }, [note, settled, roster.rows, id, client, tell, t, onOpen]);
}
