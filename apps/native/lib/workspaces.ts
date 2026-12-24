import { isAllowedOrigin } from "@novogent/core/server-address";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { z } from "zod";

import { removeStorage } from "@/lib/storage";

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
    return listSchema.parse(JSON.parse(text));
  } catch {
    return EMPTY;
  }
}

let list: List | undefined;
/** Counts the openings, so that opening a workspace again, as after a pairing, asks it anew. */
let visit = 0;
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
} {
  const { open, all } = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, now);
  return { open: all.find(({ id }) => id === open) ?? null, all, visit };
}

/** Opens the workspace at `origin`, and adds it when this phone does not know any of its addresses. */
export function openWorkspace(origin: string, addresses: readonly string[] = [origin]): Workspace {
  const { all } = now();
  const known = all.find((each) => each.addresses.some((address) => addresses.includes(address)));
  const workspace: Workspace = {
    ...known,
    id: known?.id ?? Date.now().toString(36),
    origin,
    addresses: [...new Set([origin, ...addresses, ...(known?.addresses ?? [])])],
  };
  visit += 1;
  keep({
    open: workspace.id,
    all: known ? all.map((each) => (each === known ? workspace : each)) : [...all, workspace],
  });
  return workspace;
}

/** Shows the list again, or the address form when nothing is in it. */
export const closeWorkspace = () => keep({ ...now(), open: null });

export const chooseWorkspace = (id: string) => keep({ ...now(), open: id });

/** Keeps who is signed in, or that nobody is any more. */
export function keepPerson(id: string, person: Person | null): void {
  const { open, all } = now();
  const known = all.find((each) => each.id === id);
  if (!known || JSON.stringify(known.person ?? null) === JSON.stringify(person)) return;
  const next = { ...known, person: person ?? undefined };
  keep({ open, all: all.map((each) => (each === known ? next : each)) });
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
export const forgetSession = (id: string) => SecureStore.deleteItemAsync(sessionKey(id));
