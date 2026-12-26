import type { CompanySource } from "../company/installations";
import { requireRoom, roomFor } from "../company/rooms";
import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import {
  memoryModel as memoryModelTable,
  memoryService as memoryServiceTable,
  memorySpace as memorySpaceTable,
} from "@novogent/db/schema/memory";
import { HermesApiError, memoryModel } from "@novogent/hermes";
import { HONCHO_DIMENSIONS } from "@novogent/installer/honcho";
import {
  DEFAULT_RECALL_TOKENS,
  DEFAULT_TEAM_LEARNING,
  HonchoError,
  MemoryRefusal,
  MemoryUnavailable,
  checkWorkspaceKey,
  memoryKey,
  parseMemoryKey,
  refOfPeer,
  type Conclusion,
  type MemoryFact,
  type MemoryRef,
  type MemoryService,
} from "@novogent/memory";
import { eventIterator, ORPCError } from "@orpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Access } from "../access/access";
import { chartFor } from "../access/filters";
import { organizationDesk } from "../company/organization";
import type { Context } from "../context";
import { protectedProcedure, superadminProcedure } from "../index";
import {
  ensureModelRow,
  isOwnAddress,
  modelAddress,
  MODEL_ROW,
  recommendedEmbedding,
  routeOf,
  tryEmbeddingModel,
  type ModelRow,
} from "../memory/model";
import { companyDay, endedIn, isOver, readEnds, type FactEnd } from "../memory/ends";
import { followSetup, memoryHost } from "../memory/host";
import {
  MEMORY_ROW,
  memoryOf,
  memorySilentSince,
  ownSpaces,
  readMemoryRow,
  readMemorySpaces,
  verifyMemoryTarget,
} from "../memory/runtime";
import {
  connectLocalMemory,
  connectMemory,
  disconnectMemory,
  KEEPER_SOUL,
  MemoryKeyRefused,
  MemoryNotReachable,
  MemorySpaceConflict,
} from "../memory/setup";
import { aboutCaller, leads, opensMemory } from "../memory/opening";
import { factsOfNotes, readReplyNotes } from "../memory/traces";
import {
  MemoryChangeNotUndoable,
  factNow,
  memoryChangesSince,
  memoryOfEntry,
  readerOf,
  recentMemoryWrites,
  recordMemoryWrite,
  undoMemoryWrite,
} from "../memory/writes";
import { chatInput } from "../company/chat-input";
import { botDraftSchema, botIdSchema, type BotDraftInput } from "../schemas/bots";
import { groupIdSchema } from "../schemas/groups";
import {
  addLinkedMemorySpaceSchema,
  embeddingModelsInputSchema,
  embeddingModelsSchema,
  factUntilSchema,
  learnedFactSchema,
  learnedFactTextSchema,
  memoryChangeSchema,
  memoryHostEventSchema,
  memoryHostSchema,
  memoryKeySchema,
  memoryModelSchema,
  memoryServiceSchema,
  memorySummarySchema,
  memoryWorkspaceInputSchema,
  recallTokensSchema,
  replyFactSchema,
  replyNoteSchema,
  setMemoryModelInputSchema,
  teamLearningSchema,
  type MemoryModel,
  type LearnedFact,
  type ReplyFact,
} from "../schemas/memory";
import { makeBot, type Maker } from "../company/provision";

// The company's memory service (ADR-026): turning it on and off, and the facts each memory keeps.
// Everyone reads and changes the company's facts, an owner a Bot's and a team's lead the team's. A
// Bot learns its facts in its conversations, so managing it does not open them. Every change is
// recorded and can be undone.

const PAGE_SIZE = 30;
/** The most ended facts a page lists, the latest first. */
const ENDED_SHOWN = 100;

export const memoryOff = { MEMORY_OFF: { status: 409 } } as const;

type Person = { id: string; superadmin?: boolean | null };

/** The keys of the memories the caller may open, of which `teams` names the leads; null for all. */
function readableMemories(access: Access, teams: readonly string[]): string[] | null {
  if (access.owner) return null;
  return [
    "company",
    ...(access.person ? [memoryKey({ kind: "person", userId: access.person.id })] : []),
    ...teams.filter((lead) => leads(access, lead)).map((lead) => memoryKey({ kind: "team", lead })),
  ];
}

/** The memory a key names, when this person may open it; anything else is `NOT_FOUND`. */
export async function openable(
  context: CompanySource & { person: Person | null; access: Access },
  key: string,
): Promise<MemoryRef> {
  const ref = parseMemoryKey(key);
  if (!ref) throw new ORPCError("NOT_FOUND");
  if (ref.kind === "group") await roomFor(context, await context.hermes(), ref.roomId);
  else if (!opensMemory(context.access, ref)) throw new ORPCError("NOT_FOUND");
  await verifyMemoryTarget(context, ref);
  return ref;
}

/** The connected service, or the client's `MEMORY_OFF`; its failures become errors a client acts on. */
export async function withMemory<T>(
  context: CompanySource,
  off: () => Error,
  run: (memory: MemoryService) => Promise<T>,
): Promise<T> {
  const memory = await memoryOf(context);
  if (!memory) throw off();
  try {
    return await run(memory);
  } catch (error) {
    if (error instanceof MemoryUnavailable)
      throw new ORPCError("SERVICE_UNAVAILABLE", { cause: error });
    if (error instanceof MemoryRefusal) throw new ORPCError("NOT_FOUND", { cause: error });
    throw error;
  }
}

/**
 * Changes one fact, once it proves to be the named memory's: any of a memory the caller may open,
 * and one about the caller in whichever memory keeps it.
 */
async function onFact<T>(
  context: Parameters<typeof openable>[0],
  input: { memory: string; id: string },
  off: () => Error,
  change: (memory: MemoryService, fact: { ref: MemoryRef; conclusion: Conclusion }) => Promise<T>,
): Promise<T> {
  return withMemory(context, off, async (memory) => {
    const found = await memory.factMemory(input.id);
    const mine = found && aboutCaller(context.access, found.conclusion.observed_id);
    if (!mine) await openable(context, input.memory);
    if (
      !found ||
      memoryKey(found.ref) !== input.memory ||
      !memory.opens(context.person?.id ?? "", found.conclusion.observed_id)
    )
      throw new ORPCError("NOT_FOUND");
    return change(memory, found);
  });
}

/** One memory's facts for a screen, with their last days; `ended` keeps the ended ones, else leaves them out. */
async function dated(
  db: Database,
  memory: string,
  facts: MemoryFact[],
  { ended = false }: { ended?: boolean } = {},
): Promise<LearnedFact[]> {
  const ids = facts.map((fact) => fact.id);
  const [ends, today] = await Promise.all([readEnds(db, memory, ids), companyDay(db)]);
  const shown = facts.filter((fact) => isOver(ends.get(fact.id), today) === ended);
  return (await toLearned(db, shown)).map((fact) => {
    const end = ends.get(fact.id);
    if (!end) return fact;
    const { until, guessed, asks } = end;
    return { ...fact, until, guessed, asks: asks && until < today };
  });
}

/** Facts for a screen, with the name of a person a Bot's fact is about. */
async function toLearned(db: Database, facts: MemoryFact[]): Promise<LearnedFact[]> {
  const about = new Map<string, string>();
  for (const fact of facts) {
    const ref = fact.about ? refOfPeer(fact.about) : null;
    if (ref && fact.about) about.set(fact.about, memoryKey(ref));
  }
  const people = [...about.values()]
    .map((key) => parseMemoryKey(key))
    .flatMap((ref) => (ref?.kind === "person" ? [ref.userId] : []));
  const names = new Map(
    people.length
      ? (
          await db
            .select({ id: user.id, name: user.name })
            .from(user)
            .where(inArray(user.id, people))
        ).map((row) => [row.id, row.name])
      : [],
  );
  return facts.map((fact) => {
    const key = fact.about ? (about.get(fact.about) ?? null) : null;
    const ref = key ? parseMemoryKey(key) : null;
    return {
      id: fact.id,
      text: fact.text,
      createdAt: fact.createdAt,
      about: fact.about
        ? {
            key: key ?? fact.about,
            name: ref?.kind === "person" ? (names.get(ref.userId) ?? null) : null,
          }
        : null,
      until: null,
      guessed: false,
      asks: false,
    };
  });
}

/** A fact as the memory service holds it, as the lists have it. */
const heldFact = ({ ref, conclusion }: { ref: MemoryRef; conclusion: Conclusion }): MemoryFact => ({
  id: conclusion.id,
  memory: memoryKey(ref),
  text: conclusion.content,
  createdAt: conclusion.created_at,
  about: conclusion.observed_id === conclusion.observer_id ? null : conclusion.observed_id,
  source: null,
});

/** The facts behind some notes under a reply, as they stand now; a removed one has no fact. */
async function replyFacts(
  context: CompanySource & { access: Access },
  memory: MemoryService,
  notes: readonly string[],
): Promise<ReplyFact[]> {
  const { db } = context;
  // Knowing a note's id opens nothing: whoever left the group reads none of its facts.
  const facts = await factsOfNotes(db, context.access, notes, (room) =>
    requireRoom(context, room).then(
      () => true,
      () => false,
    ),
  );
  const people = new Map<string, string>();
  const shown = await Promise.all(
    facts.map(async ({ note, id, memory: key }): Promise<ReplyFact> => {
      const now = await factNow(db, key, id);
      const found = now && (await memory.factMemory(now.id));
      if (!now || !found || memoryKey(found.ref) !== key)
        return { note, key: id, memory: key, fact: null, by: null };
      const [end, [fact]] = await Promise.all([
        readEnds(db, key, [now.id]),
        toLearned(db, [heldFact(found)]),
      ]);
      const day = end.get(now.id);
      if (now.by?.kind === "person" && now.by.id) people.set(now.by.id, "");
      return {
        note,
        key: id,
        memory: key,
        fact: fact ? { ...fact, until: day?.until ?? null, guessed: day?.guessed ?? false } : null,
        by: now.by && { ...now.by, name: now.by.kind === "bot" ? now.by.id : null },
      };
    }),
  );
  if (people.size === 0) return shown;
  const named = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, [...people.keys()]));
  for (const { id, name } of named) people.set(id, name);
  return shown.map((each) =>
    each.by?.kind === "person" && each.by.id
      ? { ...each, by: { ...each.by, name: people.get(each.by.id) || null } }
      : each,
  );
}

/** The last day a person sets, which ends the fact without asking anybody. */
const endBy = (until: string | null | undefined): FactEnd | null | undefined =>
  until ? { until, guessed: false, asks: false } : until === undefined ? undefined : null;

/** The models as the settings screen shows them, with what Honcho is set up with to reach them. */
function modelView(context: Pick<Context, "serverPort">, row: ModelRow): MemoryModel {
  return {
    address: modelAddress(context.serverPort),
    key: row.key,
    chat: routeOf(row, "chat"),
    embedding: routeOf(row, "embedding"),
  };
}

const memoryInput = z.object({ memory: memoryKeySchema });
/** A fact a person wrote, with the recorded change an undo reverses. */
const written = z.object({ id: z.string(), change: z.string() });
const factInput = memoryInput.extend({ id: z.string().min(1).max(100) });

function makeKeeper(context: Maker, keeper: Pick<BotDraftInput, "name" | "role" | "hue">) {
  return async (profileName: string, progress: NonNullable<Parameters<typeof makeBot>[3]>) => {
    const saved = await makeBot(
      context,
      {
        home: "primary",
        ...keeper,
        profileName,
        soul: KEEPER_SOUL,
        template: null,
      },
      undefined,
      progress,
    );
    return saved.bot.id;
  };
}

export const memoryServiceProcedures = {
  /** Whether the company's memory service is on, which Bot keeps it, and how much a turn recalls. */
  service: protectedProcedure.output(memoryServiceSchema).handler(async ({ context }) => {
    const [row, spaces] = await Promise.all([
      readMemoryRow(context.db),
      readMemorySpaces(context.db),
    ]);
    const own = ownSpaces(spaces);
    const admin = context.person?.superadmin === true;
    const find = (kind: "company" | "private") => spaces.find((space) => space.kind === kind);
    const company = find("company");
    const priv = find("private");
    return {
      on: row?.enabled === true && own !== null,
      url: row && admin ? row.url : null,
      spaces: row
        ? {
            company:
              admin && company
                ? { workspace: company.workspace, keySaved: company.key.length > 0 }
                : null,
            private:
              admin && priv ? { workspace: priv.workspace, keySaved: priv.key.length > 0 } : null,
            linked: spaces
              .filter((space) => space.kind === "linked")
              .map((space) => ({
                id: space.id,
                label: space.label ?? space.workspace,
                workspace: space.workspace,
              })),
          }
        : null,
      memoryBot: row?.memoryBot ?? null,
      recallTokens: row?.recallTokens ?? DEFAULT_RECALL_TOKENS,
      teamLearning: row?.teamLearning ?? DEFAULT_TEAM_LEARNING,
      connectedAt: row?.enabled && own ? row.connectedAt.getTime() : null,
      silentSince: row ? await memorySilentSince(context.db, row, spaces) : null,
    };
  }),

  /**
   * What memory holds for the company, and for its teams, people and Bots as the chart has them
   * now, counted by Honcho; and the changes made since `since`, the start of the asker's day, with
   * the latest change the asker may see.
   */
  summary: protectedProcedure
    .input(z.object({ since: z.number().int().nonnegative() }))
    .output(memorySummarySchema)
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const chart = chartFor(context.access, await organizationDesk(context).chart(false));
      const people = chart.members.flatMap((member): MemoryRef[] =>
        member.kind === "person" ? [{ kind: "person", userId: member.ref }] : [],
      );
      const bots = chart.members.flatMap((member): MemoryRef[] =>
        member.kind === "bot" ? [{ kind: "bot", profile: member.ref }] : [],
      );
      const teams = chart.teams.map((lead): MemoryRef => ({ kind: "team", lead }));
      const reader = context.person?.id ?? null;
      const [company, teamNotes, peopleNotes, botNotes] = await withMemory(
        context,
        errors.MEMORY_OFF,
        (memory) =>
          Promise.all([
            memory.noteCount([{ kind: "company" }], reader),
            memory.noteCount(teams, reader),
            memory.noteCount(people, reader),
            memory.noteCount(bots, reader),
          ]),
      );
      return {
        notes: {
          company,
          teams: chart.botsRead ? { members: teams.length, notes: teamNotes } : null,
          people: { members: people.length, notes: peopleNotes },
          bots: chart.botsRead ? { members: bots.length, notes: botNotes } : null,
        },
        changes: await memoryChangesSince(
          context.db,
          readableMemories(context.access, chart.teams),
          input.since,
          await readerOf(context.db, reader),
        ),
      };
    }),

  /**
   * Connects a memory service and turns memory on for every Bot. The first time, it also makes the
   * memory Bot, named and described in the person's language by the screen. Returns the Bots that
   * kept their built-in memory because Hermes refused the change.
   */
  /** Whether Novogent can run memory's Honcho on its own machine, and the setup that runs. */
  host: superadminProcedure.output(memoryHostSchema).handler(({ context }) => memoryHost(context)),

  /**
   * Sets memory's Honcho up in Docker on this machine and turns memory on with it, step by step;
   * a setup already running is followed instead. It goes on when the person leaves.
   */
  setUpHere: superadminProcedure
    .input(z.object({ keeper: botDraftSchema.pick({ name: true, role: true, hue: true }) }))
    .output(eventIterator(memoryHostEventSchema))
    .handler(async function* ({ context, input, signal }) {
      const person = context.person.id;
      yield* followSetup(
        {
          context,
          turnOn: (honcho) =>
            connectLocalMemory(context, person, honcho, makeKeeper(context, input.keeper)),
        },
        signal,
      );
    }),

  connect: superadminProcedure
    .input(
      z.object({
        url: z.url({ protocol: /^https?$/ }).max(500),
        company: memoryWorkspaceInputSchema,
        private: memoryWorkspaceInputSchema,
        keeper: botDraftSchema.pick({ name: true, role: true, hue: true }),
      }),
    )
    .output(z.object({ failed: z.array(botIdSchema) }))
    .errors({
      MEMORY_KEY_REFUSED: { status: 422 },
      MEMORY_SPACE_CONFLICT: { status: 422 },
      MEMORY_NOT_REACHABLE: { status: 502 },
      MEMORY_OWN_ADDRESS: { status: 422 },
    })
    .handler(async ({ context, input, errors }) => {
      if (isOwnAddress(input.url, context.serverPort)) throw errors.MEMORY_OWN_ADDRESS();
      try {
        return await connectMemory(
          context,
          context.person.id,
          input,
          makeKeeper(context, input.keeper),
        );
      } catch (error) {
        if (error instanceof MemoryKeyRefused) throw errors.MEMORY_KEY_REFUSED();
        if (error instanceof MemorySpaceConflict) throw errors.MEMORY_SPACE_CONFLICT();
        if (error instanceof MemoryNotReachable) throw errors.MEMORY_NOT_REACHABLE();
        throw error;
      }
    }),

  /** Links another computer's private workspace this installation may read, as the CEO's does. */
  addLinkedSpace: superadminProcedure
    .input(addLinkedMemorySpaceSchema)
    .output(z.object({ id: z.string() }))
    .errors({
      ...memoryOff,
      MEMORY_KEY_REFUSED: { status: 422 },
      MEMORY_SPACE_CONFLICT: { status: 422 },
      MEMORY_NOT_REACHABLE: { status: 502 },
    })
    .handler(async ({ context, input, errors }) => {
      const [row, spaces] = await Promise.all([
        readMemoryRow(context.db),
        readMemorySpaces(context.db),
      ]);
      if (!row?.enabled || !ownSpaces(spaces)) throw errors.MEMORY_OFF();
      const label = input.label.trim();
      const workspace = input.workspace.trim();
      const key = input.key.trim();
      if (spaces.some((space) => space.workspace === workspace))
        throw errors.MEMORY_SPACE_CONFLICT();
      try {
        await checkWorkspaceKey({ url: row.url, key }, workspace, { timeoutMs: 10_000 });
      } catch (error) {
        if (error instanceof HonchoError && (error.status === 401 || error.status === 403))
          throw errors.MEMORY_KEY_REFUSED();
        throw errors.MEMORY_NOT_REACHABLE();
      }
      const id = `linked-${randomBytes(6).toString("hex")}`;
      await context.db.insert(memorySpaceTable).values({
        id,
        serviceId: MEMORY_ROW,
        kind: "linked",
        workspace,
        key,
        label,
        addedBy: context.person.id,
        addedAt: new Date(),
      });
      return { id };
    }),

  /** Stops reading a linked workspace; its own data stays where it is. */
  removeLinkedSpace: superadminProcedure
    .input(z.object({ id: z.string().min(1).max(100) }))
    .output(z.object({ removed: z.literal(true) }))
    .handler(async ({ context, input }) => {
      const [found] = await context.db
        .select({ id: memorySpaceTable.id })
        .from(memorySpaceTable)
        .where(and(eq(memorySpaceTable.id, input.id), eq(memorySpaceTable.kind, "linked")))
        .limit(1);
      if (!found) throw new ORPCError("NOT_FOUND");
      await context.db
        .delete(memorySpaceTable)
        .where(and(eq(memorySpaceTable.id, input.id), eq(memorySpaceTable.kind, "linked")));
      return { removed: true as const };
    }),

  /** Turns memory off: every Bot goes back to its built-in memory, and the service keeps its facts. */
  disconnect: superadminProcedure
    .output(z.object({ failed: z.array(botIdSchema) }))
    .handler(({ context }) => disconnectMemory(context)),

  /** How much recalled memory each turn may take; more recalls more and costs more. */
  setRecall: superadminProcedure
    .input(z.object({ recallTokens: recallTokensSchema }))
    .output(z.object({ recallTokens: recallTokensSchema }))
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const row = await readMemoryRow(context.db);
      if (!row) throw errors.MEMORY_OFF();
      await context.db
        .update(memoryServiceTable)
        .set({ recallTokens: input.recallTokens })
        .where(eq(memoryServiceTable.id, MEMORY_ROW));
      return { recallTokens: input.recallTokens };
    }),

  /**
   * Which teams learn from their Bots' conversations on their own. Each one that learns runs a
   * conversation through memory's model once more; the change reaches each session at its next turn.
   */
  setTeamLearning: superadminProcedure
    .input(z.object({ teamLearning: teamLearningSchema }))
    .output(z.object({ teamLearning: teamLearningSchema }))
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const row = await readMemoryRow(context.db);
      if (!row) throw errors.MEMORY_OFF();
      await context.db
        .update(memoryServiceTable)
        .set({ teamLearning: input.teamLearning })
        .where(eq(memoryServiceTable.id, MEMORY_ROW));
      return { teamLearning: input.teamLearning };
    }),

  /**
   * The models the memory service works with, and the address and key its Honcho is set up with to
   * reach them on this server. The key is made the first time this is asked.
   */
  model: superadminProcedure
    .output(memoryModelSchema)
    .handler(async ({ context }) => modelView(context, await ensureModelRow(context.db))),

  /**
   * The embedding models a connected service offers, to pick memory's search model from, with the
   * one Novogent suggests for it. A service no model catalog describes answers an empty list.
   */
  embeddingModels: superadminProcedure
    .input(embeddingModelsInputSchema)
    .output(embeddingModelsSchema)
    .errors({ MEMORY_MODELS_UNAVAILABLE: { status: 503 } })
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes();
      try {
        const { embeds, models } = await memoryModel.embeddingModels(hub.api, input.service);
        return {
          embeds,
          models,
          recommended: recommendedEmbedding(input.service),
          dimensions: HONCHO_DIMENSIONS,
        };
      } catch (error) {
        if (error instanceof HermesApiError) throw errors.MEMORY_MODELS_UNAVAILABLE();
        throw error;
      }
    }),

  /**
   * Picks the memory service's chat or embedding model, from the model services Hermes has. A new
   * embedding model is tried with one short call at Honcho's vector size first, so a model that
   * cannot serve memory is refused here instead of in every memory write.
   */
  setModel: superadminProcedure
    .input(setMemoryModelInputSchema)
    .output(memoryModelSchema)
    .errors({
      MEMORY_EMBEDDING_REFUSED: { status: 422 },
      MEMORY_EMBEDDING_SIZE: { status: 422 },
    })
    .handler(async ({ context, input, errors }) => {
      await ensureModelRow(context.db);
      if (input.embedding) {
        const hub = await context.hermes();
        const trial = await tryEmbeddingModel(context.db, hub.api, input.embedding);
        if (trial === "refused") throw errors.MEMORY_EMBEDDING_REFUSED();
        if (trial === "wrongSize") throw errors.MEMORY_EMBEDDING_SIZE();
      }
      await context.db
        .update(memoryModelTable)
        .set({
          ...(input.chat === undefined
            ? {}
            : { chatService: input.chat?.service ?? null, chatModel: input.chat?.model ?? null }),
          ...(input.embedding === undefined
            ? {}
            : {
                embeddingService: input.embedding?.service ?? null,
                embeddingModel: input.embedding?.model ?? null,
              }),
          changedBy: context.person.id,
          changedAt: new Date(),
        })
        .where(eq(memoryModelTable.id, MODEL_ROW));
      return modelView(context, await ensureModelRow(context.db));
    }),

  /** A page of one memory's facts, newest first. */
  facts: protectedProcedure
    .input(memoryInput.extend({ page: z.number().int().min(1).max(10_000).default(1) }))
    .output(z.object({ facts: z.array(learnedFactSchema), pages: z.number().int().nonnegative() }))
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const ref = await openable(context, input.memory);
      return withMemory(context, errors.MEMORY_OFF, async (memory) => {
        const page = await memory.list(ref, input.page, PAGE_SIZE, context.person?.id ?? null);
        const facts = await dated(context.db, memoryKey(ref), page.facts);
        return { facts, pages: page.pages };
      });
    }),

  /** One memory's facts whose last day has passed, which no Bot is given any more. */
  endedFacts: protectedProcedure
    .input(memoryInput)
    .output(z.object({ facts: z.array(learnedFactSchema) }))
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const ref = await openable(context, input.memory);
      const key = memoryKey(ref);
      return withMemory(context, errors.MEMORY_OFF, async (memory) => {
        const held = await Promise.all(
          (await endedIn(context.db, key, ENDED_SHOWN)).map((id) => memory.factMemory(id)),
        );
        const facts = held.flatMap((found) => {
          if (!found || memoryKey(found.ref) !== key) return [];
          if (!memory.opens(context.person?.id ?? null, found.conclusion.observed_id)) return [];
          return [heldFact(found)];
        });
        return { facts: await dated(context.db, key, facts, { ended: true }) };
      });
    }),

  /** The facts of one memory closest in meaning to the words given. */
  searchFacts: protectedProcedure
    .input(memoryInput.extend({ query: z.string().trim().min(1).max(500) }))
    .output(z.object({ facts: z.array(learnedFactSchema) }))
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const ref = await openable(context, input.memory);
      return withMemory(context, errors.MEMORY_OFF, async (memory) => ({
        facts: await dated(context.db, memoryKey(ref), await memory.searchIn(ref, input.query)),
      }));
    }),

  /** A page of one linked workspace's facts, newest first, for reading on this installation. */
  linkedFacts: superadminProcedure
    .input(
      z.object({
        space: z.string().min(1).max(100),
        page: z.number().int().min(1).max(10_000).default(1),
      }),
    )
    .output(z.object({ facts: z.array(learnedFactSchema), pages: z.number().int().nonnegative() }))
    .errors(memoryOff)
    .handler(({ context, input, errors }) => {
      return withMemory(context, errors.MEMORY_OFF, async (memory) => {
        const page = await memory.listLinked(input.space, input.page, PAGE_SIZE);
        return { facts: await toLearned(context.db, page.facts), pages: page.pages };
      });
    }),

  /** The facts of one linked workspace nearest in meaning to the words given. */
  linkedSearch: superadminProcedure
    .input(
      z.object({
        space: z.string().min(1).max(100),
        query: z.string().trim().min(1).max(500),
      }),
    )
    .output(z.object({ facts: z.array(learnedFactSchema) }))
    .errors(memoryOff)
    .handler(({ context, input, errors }) => {
      return withMemory(context, errors.MEMORY_OFF, async (memory) => ({
        facts: await toLearned(context.db, await memory.searchLinked(input.space, input.query)),
      }));
    }),

  /**
   * Adds a fact to a memory; the Bots recall it from their next turn, and until the day after
   * `until` when it has a last day.
   */
  saveFact: protectedProcedure
    .input(memoryInput.extend({ text: learnedFactTextSchema, until: factUntilSchema.optional() }))
    .output(written)
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const ref = await openable(context, input.memory);
      return withMemory(context, errors.MEMORY_OFF, async (memory) => {
        const write = await memory.save(ref, input.text);
        const end = endBy(input.until);
        const change = await recordMemoryWrite(context.db, context.actor, write, { end });
        return { id: write.id, change };
      });
    }),

  /**
   * Changes a fact's text, its last day or both. A changed text gives the fact a new id. Without
   * `until` the last day stays; null takes it away, which brings an ended fact back.
   */
  editFact: protectedProcedure
    .input(
      factInput.extend({
        text: learnedFactTextSchema,
        until: factUntilSchema.nullable().optional(),
      }),
    )
    .output(written)
    .errors(memoryOff)
    .handler(({ context, input, errors }) =>
      onFact(context, input, errors.MEMORY_OFF, async (memory, { conclusion }) => {
        const write =
          input.text === conclusion.content && input.until !== undefined
            ? await memory.redate(input.id)
            : await memory.update(null, { id: null }, input.id, input.text);
        const end = endBy(input.until);
        const change = await recordMemoryWrite(context.db, context.actor, write, { end });
        return { id: write.id, change };
      }),
    ),

  /** Forgets a fact; its change can be undone from the memory's history. */
  forgetFact: protectedProcedure
    .input(factInput)
    .output(z.object({ change: z.string() }))
    .errors(memoryOff)
    .handler(({ context, input, errors }) =>
      onFact(context, input, errors.MEMORY_OFF, async (memory) => {
        const write = await memory.forget(null, { id: null }, input.id);
        return { change: await recordMemoryWrite(context.db, context.actor, write) };
      }),
    ),

  /** The latest changes to one memory, by people and Bots, newest first. */
  changes: protectedProcedure
    .input(memoryInput)
    .output(z.object({ changes: z.array(memoryChangeSchema) }))
    .handler(async ({ context, input }) => {
      const ref = await openable(context, input.memory);
      const reader = await readerOf(context.db, context.person?.id ?? null);
      return { changes: await recentMemoryWrites(context.db, memoryKey(ref), 50, reader) };
    }),

  /**
   * What stands about memory under the replies of a chat since a moment: how many facts the Bot was
   * given and what it changed, each cut to what the caller may open.
   */
  replyNotes: protectedProcedure
    .input(chatInput.extend({ since: z.number().int().nonnegative() }))
    .output(z.object({ notes: z.array(replyNoteSchema) }))
    .handler(async ({ context, input }) => {
      const place = { botId: input.botId, topic: input.topic ?? null };
      return { notes: await readReplyNotes(context.db, context.access, place, input.since) };
    }),

  /** The same under the replies of a group. */
  groupReplyNotes: protectedProcedure
    .input(z.object({ groupId: groupIdSchema, since: z.number().int().nonnegative() }))
    .output(z.object({ notes: z.array(replyNoteSchema) }))
    .handler(async ({ context, input }) => {
      const place = { room: input.groupId };
      return { notes: await readReplyNotes(context.db, context.access, place, input.since) };
    }),

  /** The facts behind notes under a reply, as they stand now and as far as the caller may open them. */
  replyFacts: protectedProcedure
    .input(z.object({ notes: z.array(z.string().min(1).max(100)).min(1).max(50) }))
    .output(z.object({ facts: z.array(replyFactSchema) }))
    .errors(memoryOff)
    .handler(({ context, input, errors }) =>
      withMemory(context, errors.MEMORY_OFF, async (memory) => ({
        facts: await replyFacts(context, memory, input.notes),
      })),
    ),

  /** Undoes a fact's latest change, as a change of its own. */
  undoChange: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(100) }))
    .output(z.object({ memory: memoryKeySchema }))
    .errors({ ...memoryOff, CHANGE_NOT_UNDOABLE: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const reader = await readerOf(context.db, context.person?.id ?? null);
      const entry = await memoryOfEntry(context.db, input.id, reader);
      if (!entry) throw new ORPCError("NOT_FOUND");
      if (!aboutCaller(context.access, entry.observed)) await openable(context, entry.memory);
      return withMemory(context, errors.MEMORY_OFF, async (memory) => {
        try {
          return await undoMemoryWrite(context.db, memory, context.actor, input.id);
        } catch (error) {
          if (error instanceof MemoryChangeNotUndoable) throw errors.CHANGE_NOT_UNDOABLE();
          throw error;
        }
      });
    }),
};
