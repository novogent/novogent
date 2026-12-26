import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";

/**
 * What every company desk shares: a clock a test can set, and the listeners told whenever the
 * desk's records change, which `live.watch` carries to open screens.
 */
export abstract class CompanyDesk {
  private readonly listeners = new Set<() => void>();
  private tail: Promise<unknown> = Promise.resolve();

  protected constructor(private readonly clock?: () => number) {}

  protected now(): number {
    return this.clock?.() ?? Date.now();
  }

  /** Called whenever the desk's records change, so open screens read them again. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected changed(): void {
    for (const listener of this.listeners) listener();
  }

  /** Runs one piece of the desk's work at a time, in order; one that failed holds up none after it. */
  protected exclusive<T>(run: () => Promise<T>): Promise<T> {
    const work = this.tail.then(run);
    this.tail = work.catch(() => undefined);
    return work;
  }
}

/** The change a new version undoes, when it is an undo, and the moment it is written. */
export interface VersionOptions {
  undoes?: string | null;
  now?: number;
}

/**
 * Writes the next version of a view or an app with its audit entry, inside the caller's
 * transaction. A removal (`next` null) keeps the live version's content, in a row marked removed.
 * Returns the entry, or null when nothing would change.
 */
export async function writeVersion<Content extends { title: string }>(
  tx: Tx,
  change: {
    actor: Actor;
    subject: "view" | "app";
    name: string;
    id: string;
    previous: (Content & { id: string; removed: boolean }) | undefined;
    next: Content | null;
    same: (a: Content, b: Content) => boolean;
  },
  { undoes = null, now }: VersionOptions,
  insert: (
    row: {
      id: string;
      name: string;
      at: Date;
      removed: boolean;
      actorKind: Actor["kind"];
      actorId: string | null;
    },
    content: Content,
  ) => Promise<unknown>,
): Promise<string | null> {
  const { actor, subject, name, id, previous, next, same } = change;
  const live = previous && !previous.removed ? previous : null;
  const content = next ?? live;
  if (!content || (next && live && same(live, next))) return null;
  const at = await entryMoment(tx, now);
  const removed = next === null;
  await insert({ id, name, at, removed, actorKind: actor.kind, actorId: actor.id }, content);
  return recordChange(tx, {
    actor,
    at,
    subject,
    subjectId: name,
    before: live && { version: live.id, title: live.title },
    after: next && { version: id, title: next.title },
    undoes,
  });
}

/** A plugin tool call the server refuses, with words the Bot can act on. */
export class ToolRefusal extends Error {
  override name = "ToolRefusal";
}
