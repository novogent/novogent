import { companyRoster } from "../live/company-roster";
import { discoverBots, profileName } from "../company/identity";
import {
  ProfileWriteConflict,
  ProfileWritesUnavailable,
  searchChats,
  type ChatSearchHit,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { protectedProcedure } from "../index";
import { rosterWatch } from "../live/roster";
import { botIdSchema } from "../schemas/bots";
import {
  ROSTER_SEARCH_MAX,
  rosterSearchInputSchema,
  rosterSearchSchema,
  sectionNameSchema,
  sectionSchema,
  sectionUndoSchema,
  type ChatMatch,
  type SnippetPart,
} from "../schemas/roster";
import { sectionIdSchema } from "../schemas/section-id";

const okSchema = z.object({ ok: z.boolean() });
const botIdsSchema = z.array(botIdSchema).max(1000);

/** Hermes's refusals of a section write, as the client's translated errors know them. */
async function sectionWrite<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ProfileWritesUnavailable) {
      throw new ORPCError("NOT_IMPLEMENTED", { message: "This Hermes does not take sections." });
    }
    if (error instanceof ProfileWriteConflict) {
      throw new ORPCError("CONFLICT", { message: "Hermes did not keep the change." });
    }
    throw error;
  }
}

/** ">>>pine<<<apple…" as pieces, the searched words marked; Hermes's "..." edges read as "…". */
export function snippetParts(raw: string): SnippetPart[] {
  const flat = raw
    .replace(/\s+/g, " ")
    .replace(/^\.\.\.\s*/, "…")
    .replace(/\s*\.\.\.$/, "…")
    .trim();
  const parts: SnippetPart[] = [];
  const marks = />>>(.*?)<<</g;
  let at = 0;
  for (let match = marks.exec(flat); match; match = marks.exec(flat)) {
    if (match.index > at) parts.push({ text: flat.slice(at, match.index), match: false });
    if (match[1]) parts.push({ text: match[1], match: true });
    at = match.index + match[0].length;
  }
  if (at < flat.length) parts.push({ text: flat.slice(at).replace(/>>>|<<</g, ""), match: false });
  return parts;
}

function toChatMatch(botId: string, hit: ChatSearchHit): ChatMatch {
  return {
    botId,
    topic: hit.topic,
    from: hit.role === "user" ? "you" : hit.role === "assistant" ? "bot" : "unknown",
    parts: snippetParts(hit.snippet),
    at: hit.at === null ? null : Math.round(hit.at * 1000),
  };
}

export const rosterRouter = {
  /** Reads the Bots again now (after a Bot was made, or when the app comes back to the front). */
  refresh: protectedProcedure.output(okSchema).handler(async ({ context }) => {
    await companyRoster(context).refresh();
    return { ok: true };
  }),

  /** Searches every Bot's Bot Chat and topics; Bots are matched by name and role on the client. */
  search: protectedProcedure
    .input(rosterSearchInputSchema)
    .output(rosterSearchSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const known = rosterWatch(hub).botIds();
      const ids = known.length > 0 ? known : (await discoverBots(hub)).map((row) => row.botId);
      const found = await Promise.allSettled(
        ids.map(async (id) =>
          (await searchChats(hub.api, profileName(hub, id), input.query)).map((hit) =>
            toChatMatch(id, hit),
          ),
        ),
      );
      const matches = found
        .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
        .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
        .slice(0, ROSTER_SEARCH_MAX);
      return { matches, partial: found.some((result) => result.status === "rejected") };
    }),

  sections: {
    /** A new section at the end of the list, with these Bots in it. */
    create: protectedProcedure
      .input(z.object({ name: sectionNameSchema, botIds: botIdsSchema.default([]) }))
      .output(sectionSchema)
      .handler(async ({ context, input }) => {
        const watch = rosterWatch(await context.hermes());
        return sectionWrite(() => watch.createSection(input.name, input.botIds));
      }),

    rename: protectedProcedure
      .input(z.object({ id: sectionIdSchema, name: sectionNameSchema }))
      .output(okSchema)
      .handler(async ({ context, input }) => {
        const watch = rosterWatch(await context.hermes());
        await sectionWrite(() => watch.renameSection(input.id, input.name));
        return { ok: true };
      }),

    /** Deletes a section without asking: its Bots go back to the top, and the answer undoes it. */
    remove: protectedProcedure
      .input(z.object({ id: sectionIdSchema }))
      .output(z.object({ undo: sectionUndoSchema.nullable() }))
      .handler(async ({ context, input }) => {
        const watch = rosterWatch(await context.hermes());
        return { undo: await sectionWrite(() => watch.deleteSection(input.id)) };
      }),

    restore: protectedProcedure
      .input(sectionUndoSchema)
      .output(okSchema)
      .handler(async ({ context, input }) => {
        const watch = rosterWatch(await context.hermes());
        await sectionWrite(() => watch.restoreSection(input));
        return { ok: true };
      }),

    /** Files Bots on a section, or takes them off any with `sectionId: null`. */
    file: protectedProcedure
      .input(z.object({ botIds: botIdsSchema.min(1), sectionId: sectionIdSchema.nullable() }))
      .output(okSchema)
      .handler(async ({ context, input }) => {
        const watch = rosterWatch(await context.hermes());
        const known = await sectionWrite(() => watch.fileBots(input.botIds, input.sectionId));
        if (!known) throw new ORPCError("NOT_FOUND", { message: "No such section." });
        return { ok: true };
      }),
  },
};
