import { randomUUID } from "node:crypto";

import {
  profiles,
  ProfileWriteConflict,
  ProfileWritesUnavailable,
  sectionList,
  sectionListRecords,
  sectionPlacement,
  type HermesHub,
} from "@novogent/hermes";

import { BindingError, savedRoster, type BoundProfile } from "../company/bindings";
import { rosterOperation, sameSection, sectionCatalog } from "../company/filing";
import { bindingOf } from "../company/identity";
import { rosterReaders, type CompanySource } from "../company/installations";
import { RemoteHome } from "../company/remote";
import type { Section, SectionUndo } from "../schemas/roster";
import { companyRoster } from "./company-roster";
import { rosterWatch, withTimeout } from "./roster";

type Member = { home: HermesHub | RemoteHome; bot: BoundProfile };
type Move = { member: Member; before: Section | null; after: Section | null };

async function place(context: CompanySource, { member: { home, bot }, before, after }: Move) {
  const action = { op: "place", before, after } as const;
  const write = async () => {
    if (home instanceof RemoteHome) {
      const current = await context.installations?.remoteBinding(bot.botId);
      if (current?.home !== home || current.bot.bindingId !== bot.bindingId)
        throw new BindingError("changed");
      const result = await home.filing(current.bot, action);
      await current.verify();
      return result;
    }
    const hub = await context.hermes(bot.botId);
    if (home !== hub || bindingOf(hub, bot.botId).bindingId !== bot.bindingId)
      throw new BindingError("changed");
    return rosterOperation(hub, bot.profile.name, action);
  };
  const result = await write();
  if (result.op !== "place") throw new BindingError("mismatch");
  if (result.status === "conflict") throw new ProfileWriteConflict("The Bot moved.");
  if (result.status === "unavailable") throw new ProfileWritesUnavailable("Cannot file Bot.");
}

function unchanged(a: Section[], b: Section[]) {
  return a.length === b.length && a.every((section, i) => sameSection(section, b[i] ?? null));
}

async function readSections(context: CompanySource) {
  const members = new Map<string, Member>();
  const placements = new Map<string, Section | null>();
  const readers = await rosterReaders(context);
  const parts = await Promise.all(
    readers.map(async (reader) => {
      const source = await withTimeout(reader.read(), 5000).catch(() => null);
      if (source) return { source, known: source.bots, primary: reader.primary };
      const saved = reader.id && !reader.primary ? await savedRoster(context.db, reader.id) : null;
      return { source, known: saved?.bots, primary: reader.primary };
    }),
  );
  const main = parts.find((part) => part.primary)?.source;
  if (!main || main.home instanceof RemoteHome) throw new BindingError("unreachable");
  const hub = main.home;
  for (const { source, known } of parts) {
    for (const bot of known ?? []) placements.set(bot.botId, sectionPlacement(bot.profile));
    if (source) for (const bot of source.bots) members.set(bot.botId, { home: source.home, bot });
  }
  const stored = sectionList(main.bots.find((bot) => bot.main)?.profile ?? null);
  const list = sectionCatalog(stored, placements.values());

  function occupants(id: string) {
    if (parts.some((part) => !part.known)) throw new BindingError("unreachable");
    return [...placements].filter(([, section]) => section?.id === id).map(([botId]) => botId);
  }

  async function save(next: Section[], ids: string[], after: Section | null) {
    const moves: Move[] = [];
    for (const id of new Set(ids)) {
      const member = members.get(id);
      if (!member) throw new BindingError(placements.has(id) ? "unreachable" : "removed");
      const before = placements.get(id) ?? null;
      if (!sameSection(before, after)) moves.push({ member, before, after });
    }
    const applied: Move[] = [];
    try {
      for (const move of moves) {
        await place(context, move);
        applied.push(move);
      }
      if (!unchanged(stored, next)) {
        const { look } = await profiles.configureProfile(hub, "default", {
          uiMeta(row) {
            if (!row || !unchanged(stored, sectionList(row)))
              throw new ProfileWriteConflict("The section list changed.");
            return sectionListRecords(row, () => next);
          },
        });
        if (look === "unavailable") throw new ProfileWritesUnavailable("Cannot save sections.");
      }
    } catch (error) {
      // Only reverse acknowledged moves. The same compare-and-swap protects subsequent edits.
      let incomplete = false;
      for (const { member, before, after } of applied.reverse()) {
        try {
          await place(context, { member, before: after, after: before });
        } catch {
          incomplete = true;
        }
      }
      if (error instanceof ProfileWritesUnavailable) rosterWatch(hub).disableSorting();
      if (incomplete) throw new ProfileWriteConflict("Some Bots moved during the section change.");
      throw error;
    } finally {
      await companyRoster(context).refresh();
    }
  }

  return {
    async createSection(name: string, botIds: string[]) {
      const section = { id: randomUUID(), name };
      await save([...list, section], botIds, section);
      return section;
    },
    async renameSection(id: string, name: string) {
      if (!list.some((s) => s.id === id))
        throw new ProfileWriteConflict("Section no longer exists.");
      const renamed = { id, name };
      await save(
        list.map((s) => (s.id === id ? renamed : s)),
        occupants(id),
        renamed,
      );
    },
    async deleteSection(id: string) {
      const index = list.findIndex((s) => s.id === id);
      const section = list[index];
      if (!section) return null;
      const botIds = occupants(id);
      await save(
        list.filter((s) => s.id !== id),
        botIds,
        null,
      );
      return { section, index, botIds };
    },
    async restoreSection({ section, index, botIds }: SectionUndo) {
      if (list.some((s) => s.id === section.id))
        throw new ProfileWriteConflict("Section already exists.");
      const next = [...list];
      next.splice(Math.min(index, next.length), 0, section);
      const free = botIds.filter((id) => placements.get(id) === null);
      await save(next, free, section);
    },
    async fileBots(ids: string[], sectionId: string | null) {
      const section = list.find((s) => s.id === sectionId) ?? null;
      if (sectionId && !section) return false;
      const next =
        section && !stored.some((s) => s.id === section.id) ? [...stored, section] : stored;
      await save(next, ids, section);
      return true;
    },
  };
}

const writes = new WeakMap<CompanySource["db"], Promise<void>>();
export function changeSections<T>(
  context: CompanySource,
  change: (sections: Awaited<ReturnType<typeof readSections>>) => Promise<T>,
) {
  const previous = writes.get(context.db) ?? Promise.resolve();
  const next = previous.then(() => readSections(context)).then(change);
  writes.set(
    context.db,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}
