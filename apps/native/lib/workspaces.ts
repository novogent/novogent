import { isAllowedOrigin } from "@novogent/core/server-address";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { z } from "zod";

import { forgetPush } from "@/lib/push-store";
import { forgetList, hasStorage, removeStorage } from "@/lib/storage";

// Each Novogent this phone knows, with a sign-in of its own. Everything lies in the Keychain or the
// Android Keystore, the sessions one by one, so that signing out of one touches no other.

const LIST_KEY = "novogent.workspaces";
const sessionKey = (id: string) => `novogent.session.${id}`;

export const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  /** Their picture, a data address the size of a mark. */
  image: z.string().nullish(),
});
export type Person = z.infer<typeof personSchema>;

const workspaceSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+$/),
  /** The address in use. */
  origin: z.string().refine(isAllowedOrigin),
  /** Every address it answers at, as its pairing code told; `origin` among them. */
  addresses: z.array(z.string().refine(isAllowedOrigin)).min(1),
  /** The sign-in's id, by which its server proves a home address; none until it was read once. */
  session: z.string().optional(),
  /** The key by which its server proves that this sign-in is over. */
  end: z.string().optional(),
  /** Who signed in last, to open the app before the server answers. */
  person: personSchema.optional(),
});
export type Workspace = z.infer<typeof workspaceSchema>;

const listSchema = z.object({ open: z.string().nullable(), all: z.array(workspaceSchema) });
type List = z.infer<typeof listSchema>;

const EMPTY: List = { open: null, all: [] };

function read(): List {
  const text = SecureStore.getItem(LIST_KEY);
  if (text === null) return EMPTY;
  try {
    const kept = listSchema.parse(JSON.parse(text));
    if (!outlived(kept)) return kept;
    SecureStore.setItem(LIST_KEY, JSON.stringify(EMPTY));
    for (const { id } of kept.all) void forgetSession(id).catch(() => undefined);
  } catch {
    // A list that cannot be read is no list.
  }
  return EMPTY;
}

/**
 * Whether these sign-ins are from an app that was deleted: the Keychain outlives it, its files do
 * not. Who deleted the app and installs it again signs in again.
 */
const outlived = ({ all }: List): boolean =>
  Platform.OS === "ios" &&
  all.some(({ person }) => person) &&
  !all.some(({ id }) => hasStorage(id));

let list: List | undefined;
/** Counts the openings, so that opening a workspace again, as after a pairing, asks it anew. */
let visit = 0;
/** The workspace the person came from to the list of them, for the way back. */
let left: string | null = null;
const listeners = new Set<() => void>();
const now = () => (list ??= read());

function keep(next: List) {
  list = next;
  SecureStore.setItem(LIST_KEY, JSON.stringify(next));
  for (const listener of listeners) listener();
}

/** The workspaces of this phone and the one that is open. */
export function useWorkspaces(): {
  open: Workspace | null;
  all: readonly Workspace[];
  visit: number;
  /** The open workspace before the list, while somebody is signed in to it. */
  before: Workspace | null;
} {
  const { open, all } = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, now);
  return {
    open: all.find(({ id }) => id === open) ?? null,
    all,
    visit,
    before: all.find(({ id, person }) => id === left && person) ?? null,
  };
}

/**
 * Opens the workspace at `origin`: `known`, or a new one on this phone. One that only lists the
 * address is `known` after it proved to be there (`workspaceBehind`), for any server can name an
 * address that is not its own.
 */
export function openWorkspace(
  origin: string,
  addresses: readonly string[] = [origin],
  known: Workspace | undefined = now().all.find((each) => each.origin === origin),
): Workspace {
  const { all } = now();
  const workspace: Workspace = {
    ...known,
    id: known?.id ?? Date.now().toString(36),
    origin,
    addresses: [...new Set([origin, ...addresses, ...(known?.addresses ?? [])])],
  };
  visit += 1;
  keep({
    open: workspace.id,
    all: known ? all.map((each) => (each.id === known.id ? workspace : each)) : [...all, workspace],
  });
  return workspace;
}

/** Shows the list again, or the address form when nothing is in it. */
export function closeWorkspace(): void {
  left = now().open;
  keep({ ...now(), open: null });
}

export const chooseWorkspace = (id: string) => keep({ ...now(), open: id });

/** A workspace of this phone, outside React; undefined once it was taken off. */
export const knownWorkspace = (id: string): Workspace | undefined =>
  now().all.find((each) => each.id === id);

/** The workspace that answers at an address, if this phone knows it, and the id of the open one. */
export function workspaceAt(origin: string): { workspace?: Workspace; open: string | null } {
  const { open, all } = now();
  const workspace =
    all.find((each) => each.origin === origin) ??
    all.find((each) => each.addresses.includes(origin));
  return { workspace, open };
}

/** Changes what is kept of a workspace, and only then says so. */
function change(id: string, told: Partial<Omit<Workspace, "id">>): void {
  const { open, all } = now();
  const known = all.find((each) => each.id === id);
  if (!known) return;
  const next = { ...known, ...told };
  if (JSON.stringify(known) === JSON.stringify(next)) return;
  keep({ open, all: all.map((each) => (each === known ? next : each)) });
}

/** Keeps who is signed in, or that nobody is any more. */
export const keepPerson = (id: string, person: Person | null): void =>
  change(id, person ? { person } : { person: undefined, session: undefined, end: undefined });

/** Keeps the address in use here, one of the workspace's own. */
export const moveWorkspace = (id: string, origin: string): void => change(id, { origin });

/** Keeps what the server told of the sign-in and every address it answers at. */
export function keepServer(
  id: string,
  told: { session?: string; end?: string; addresses?: string[] },
): void {
  const origin = now().all.find((each) => each.id === id)?.origin;
  const addresses = told.addresses?.filter(isAllowedOrigin);
  change(id, {
    ...(told.session ? { session: told.session } : {}),
    ...(told.end ? { end: told.end } : {}),
    ...(origin && addresses?.length ? { addresses: [...new Set([origin, ...addresses])] } : {}),
  });
}

/** Takes a workspace off this phone, its sign-in included. */
export async function removeWorkspace(id: string): Promise<void> {
  await forgetSession(id);
  removeStorage(id);
  const { open, all } = now();
  keep({ open: open === id ? null : open, all: all.filter((each) => each.id !== id) });
}

/** The session cookies of a workspace, as its server takes them back. */
export const sessionOf = (id: string) => SecureStore.getItemAsync(sessionKey(id));
export const keepSession = (id: string, cookie: string) =>
  SecureStore.setItemAsync(sessionKey(id), cookie);
/** Keeps a new sign-in, made at the address the person chose. */
export async function startSession(id: string, cookie: string): Promise<void> {
  change(id, { session: undefined, end: undefined });
  await keepSession(id, cookie);
}
/** Forgets a sign-in, and with it the chat list and the notifications it got. */
export async function forgetSession(id: string): Promise<void> {
  await SecureStore.deleteItemAsync(sessionKey(id));
  forgetList(id);
  await forgetPush(id);
}
