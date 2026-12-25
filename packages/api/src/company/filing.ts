import {
  profiles,
  ProfileWriteConflict,
  ProfileWritesUnavailable,
  placementRecords,
  sectionPlacement,
  searchChats,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { foldText } from "../schemas/fold-text";
import {
  chatMatchSchema,
  rosterSearchInputSchema,
  sectionSchema,
  topicMatchSchema,
  type Section,
} from "../schemas/roster";

export const rosterAction = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("search"),
    query: rosterSearchInputSchema.shape.query,
    role: z.enum(["user", "assistant"]).optional(),
    /** Seconds since the epoch, as Hermes keeps times. */
    after: z.number().optional(),
    before: z.number().optional(),
  }),
  z.strictObject({
    op: z.literal("place"),
    before: sectionSchema.nullable(),
    after: sectionSchema.nullable(),
  }),
]);
export type RosterAction = z.infer<typeof rosterAction>;
export const rosterResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("search"),
    hits: z.array(
      z.strictObject({
        topic: chatMatchSchema.shape.topic,
        snippet: z.string(),
        role: z.enum(["user", "assistant"]),
        writer: z
          .strictObject({ name: z.string().nullable(), ids: z.array(z.string()) })
          .nullable(),
        at: z.number().nullable(),
      }),
    ),
    topics: z.array(
      z.strictObject({
        topic: topicMatchSchema.shape.topic,
        archived: z.boolean(),
        at: z.number().nullable(),
      }),
    ),
  }),
  z.strictObject({ op: z.literal("place"), status: z.enum(["saved", "unavailable", "conflict"]) }),
]);

/** A unanimous profile rename takes precedence over the stored title. */
export function sectionCatalog(stored: Section[], placements: Iterable<Section | null>) {
  const names = new Map<string, Set<string>>();
  for (const placement of placements) {
    if (!placement?.name) continue;
    names.set(placement.id, (names.get(placement.id) ?? new Set()).add(placement.name));
  }
  const list = stored.map((section) => {
    const set = names.get(section.id);
    return { id: section.id, name: set?.size === 1 ? ([...set][0] ?? section.name) : section.name };
  });
  const listed = new Set(list.map((s) => s.id));
  for (const [id, set] of names) {
    const name = [...set][0];
    if (!listed.has(id) && name && sectionSchema.shape.id.safeParse(id).success)
      list.push({ id, name });
  }
  return list;
}

export function sameSection(a: Section | null, b: Section | null) {
  return a?.id === b?.id && a?.name === b?.name;
}

/** Whether a title has every word of the query, whatever its case and accents. */
export function titleHas(title: string, query: string): boolean {
  const { folded } = foldText(title);
  return foldText(query)
    .folded.split(" ")
    .every((word) => folded.includes(word));
}

export async function rosterOperation(
  hub: HermesHub,
  name: string,
  action: RosterAction,
): Promise<z.infer<typeof rosterResult>> {
  if (action.op === "search") {
    const { op: _op, query, ...filter } = action;
    const { hits, topics } = await searchChats(hub.api, name, query, filter);
    return {
      op: "search",
      hits,
      topics: topics.filter(({ topic }) => titleHas(topic.title, action.query)),
    };
  }
  try {
    const { look } = await profiles.configureProfile(hub, name, {
      uiMeta(row) {
        if (!row || !sameSection(sectionPlacement(row), action.before))
          throw new ProfileWriteConflict("The Bot moved to another section.");
        return placementRecords(row, action.after);
      },
    });
    return { op: "place", status: look };
  } catch (error) {
    if (error instanceof ProfileWriteConflict) return { op: "place", status: "conflict" };
    if (error instanceof ProfileWritesUnavailable) return { op: "place", status: "unavailable" };
    throw error;
  }
}
