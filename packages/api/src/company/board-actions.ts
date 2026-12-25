import { HermesApiError, kanban, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { cardStatusSchema, createCardInputSchema } from "../schemas/board";

const id = z.string().regex(kanban.CARD_ID);
const reason = z.string();
const fileId = z.int().nonnegative();
/** A file's bytes in base64, so an action reaches a board on another computer as it is. */
const data = z.string().max(Math.ceil(kanban.CARD_FILE_BYTES / 3) * 4);
const { title } = createCardInputSchema.shape;
const patch = z.strictObject({
  status: cardStatusSchema.exclude(["running"]).optional(),
  // Absent keeps the current assignee. False clears it. True selects the verified profile.
  assign: z.boolean().optional(),
  title: title.optional(),
  body: z.string().optional(),
  priority: z.int().optional(),
  blockReason: reason.optional(),
  result: z.string().nullable().optional(),
  summary: z.string().optional(),
});

/** Card IDs belong to this board. No command carries an installation or a profile name. */
export const boardAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("readCard"), id }),
  z.strictObject({ op: z.literal("comment"), id, body: z.string().min(1), author: z.string() }),
  z.strictObject({ op: z.literal("schedule"), id, reason }),
  z.strictObject({ op: z.literal("reclaim"), id, reason }),
  z.strictObject({ op: z.literal("makeReady"), id }),
  z.strictObject({ op: z.literal("park"), id, reason }),
  z.strictObject({ op: z.literal("unfollow"), id }),
  z.strictObject({ op: z.literal("keepWhole") }),
  z.strictObject({
    op: z.literal("createCard"),
    title,
    body: z.string(),
    assign: z.boolean(),
    goalMode: z.boolean(),
    priority: z.int().optional(),
    parents: z.array(id).optional(),
    idempotencyKey: z.string().min(1).optional(),
  }),
  z.strictObject({ op: z.literal("linkCards"), id, waitsOn: id }),
  z.strictObject({ op: z.literal("unlinkCards"), id, waitsOn: id }),
  z.strictObject({
    op: z.literal("attachFile"),
    id,
    name: z.string().min(1).max(255),
    type: z.string().max(255),
    author: z.string(),
    data,
  }),
  z.strictObject({ op: z.literal("readFile"), id, fileId }),
  z.strictObject({ op: z.literal("removeFile"), id, fileId }),
  z.strictObject({ op: z.literal("readBoard") }),
  z.strictObject({ op: z.literal("listCards") }),
  z.strictObject({ op: z.literal("readCardDetail"), id }),
  z.strictObject({ op: z.literal("updateCard"), id, patch }),
  z.strictObject({ op: z.literal("dispatchNow") }),
  z.strictObject({ op: z.literal("blockedOnPerson") }),
  z.strictObject({ op: z.literal("activeWorkers") }),
]);
export type BoardAction = z.infer<typeof boardAction>;

const card = kanban.cardSchema.strict().extend({ id });
const listed = kanban.boardCardSchema.strict().extend({
  id,
  progress: kanban.boardCardSchema.shape.progress.unwrap().unwrap().strict().nullish(),
});
const board = z.strictObject({
  columns: z.array(z.strictObject({ name: z.string(), cards: z.array(listed) })),
  assignees: z.array(z.string()),
});
const { comments, events, link_tasks } = kanban.cardDetailSchema.shape;
const detail = kanban.cardDetailSchema.strict().extend({
  task: listed,
  comments: z.array(comments.element.strict()),
  events: z.array(events.element.strict()),
  links: z.strictObject({ parents: z.array(id), children: z.array(id) }),
  link_tasks: z.array(link_tasks.element.strict().extend({ id })),
  attachments: z.array(kanban.cardFileSchema.strict()),
});
const blocked = z.strictObject({
  card: listed,
  stuck: z.enum(kanban.STUCK),
  reason: z.string().nullable(),
  since: z.number().nullable(),
  later: z
    .array(
      z.strictObject({
        id,
        title: z.string(),
        assignee: z.string().nullable(),
        createdAt: z.number().nullable(),
      }),
    )
    .nullable(),
});
const worker = kanban.workerSchema.strict().extend({ task_id: id });
const failure = z.strictObject({ error: z.enum(["NOT_FOUND", "REFUSED", "UNAVAILABLE"]) });

function reply<const Op extends BoardAction["op"], Value extends z.ZodType>(op: Op, value: Value) {
  return z.strictObject({
    op: z.literal(op),
    outcome: z.union([z.strictObject({ value }), failure]),
  });
}

export const boardResult = z.discriminatedUnion("op", [
  reply("readCard", card.nullable()),
  reply("comment", z.null()),
  reply("schedule", card.nullable()),
  reply("reclaim", z.boolean()),
  reply("makeReady", card.nullable()),
  reply("park", z.null()),
  reply("unfollow", z.null()),
  reply("keepWhole", z.null()),
  reply("createCard", card),
  reply("linkCards", z.enum(kanban.LINK_ANSWERS)),
  reply("unlinkCards", z.boolean()),
  reply("attachFile", kanban.cardFileSchema.strict()),
  reply("readFile", z.string()),
  reply("removeFile", z.null()),
  reply("readBoard", board),
  reply("listCards", z.array(listed)),
  reply("readCardDetail", detail.nullable()),
  reply("updateCard", card.nullable()),
  reply("dispatchNow", z.null()),
  reply("blockedOnPerson", z.array(blocked)),
  reply("activeWorkers", z.array(worker)),
]);
export type BoardResult = z.infer<typeof boardResult>;

/** Hermes finds a file by its number alone, and the caller may open only the card they named. */
const holdsFile = async (api: HermesHub["api"], { id, fileId }: { id: string; fileId: number }) =>
  (await kanban.readCardDetail(api, id))?.attachments.some((file) => file.id === fileId) === true;

async function perform(hub: HermesHub, profile: string, action: BoardAction): Promise<BoardResult> {
  const { api } = hub;
  const { op } = action;
  switch (op) {
    case "readCard":
      return { op, outcome: { value: await kanban.readCard(api, action.id) } };
    case "comment":
      await kanban.comment(api, action.id, action.body, action.author);
      return { op, outcome: { value: null } };
    case "schedule":
      return { op, outcome: { value: await kanban.schedule(api, action.id, action.reason) } };
    case "reclaim":
      return { op, outcome: { value: await kanban.reclaim(api, action.id, action.reason) } };
    case "makeReady":
      return { op, outcome: { value: await kanban.makeReady(api, action.id) } };
    case "park":
      await kanban.park(api, action.id, action.reason);
      return { op, outcome: { value: null } };
    case "unfollow":
      await kanban.unfollow(api, action.id);
      return { op, outcome: { value: null } };
    case "keepWhole":
      await kanban.keepWhole(api);
      return { op, outcome: { value: null } };
    case "createCard": {
      const value = await kanban.createCard(api, {
        title: action.title,
        body: action.body,
        assignee: action.assign ? profile : null,
        goalMode: action.goalMode,
        priority: action.priority,
        parents: action.parents,
        idempotencyKey: action.idempotencyKey,
      });
      return { op, outcome: { value } };
    }
    case "linkCards":
      return { op, outcome: { value: await kanban.linkCards(api, action.id, action.waitsOn) } };
    case "unlinkCards":
      return { op, outcome: { value: await kanban.unlinkCards(api, action.id, action.waitsOn) } };
    case "attachFile": {
      const bytes = new Uint8Array(Buffer.from(action.data, "base64"));
      const { id: card, name, type, author } = action;
      return {
        op,
        outcome: { value: await kanban.attachFile(api, card, { name, type, bytes, author }) },
      };
    }
    case "readFile": {
      if (!(await holdsFile(api, action))) return { op, outcome: { error: "NOT_FOUND" } };
      const bytes = await kanban.readFile(api, action.fileId);
      return { op, outcome: { value: Buffer.from(bytes).toString("base64") } };
    }
    case "removeFile":
      if (!(await holdsFile(api, action))) return { op, outcome: { error: "NOT_FOUND" } };
      await kanban.removeFile(api, action.fileId);
      return { op, outcome: { value: null } };
    case "readBoard":
      return { op, outcome: { value: await kanban.readBoard(api) } };
    case "listCards":
      return { op, outcome: { value: await kanban.listCards(api, { archived: true }) } };
    case "readCardDetail":
      return { op, outcome: { value: await kanban.readCardDetail(api, action.id) } };
    case "updateCard": {
      const { assign, ...fields } = action.patch;
      const value = await kanban.updateCard(api, action.id, {
        ...fields,
        assignee: assign === undefined ? undefined : assign ? profile : null,
      });
      return { op, outcome: { value } };
    }
    case "dispatchNow":
      await kanban.dispatchNow(api);
      return { op, outcome: { value: null } };
    case "blockedOnPerson":
      return { op, outcome: { value: await kanban.blockedOnPerson(api) } };
    case "activeWorkers":
      return { op, outcome: { value: await kanban.activeWorkers(api) } };
  }
}

export async function executeBoard(
  hub: HermesHub,
  profile: string,
  action: BoardAction,
): Promise<BoardResult> {
  const { op } = action;
  const parsed = boardAction.safeParse(action);
  if (!parsed.success) return { op, outcome: { error: "REFUSED" } };
  try {
    return boardResult.parse(await perform(hub, profile, parsed.data));
  } catch (error) {
    const status = error instanceof HermesApiError ? error.status : null;
    if (status === 404) return { op, outcome: { error: "NOT_FOUND" } };
    if (status === 400 || status === 409) return { op, outcome: { error: "REFUSED" } };
    return { op, outcome: { error: "UNAVAILABLE" } };
  }
}
