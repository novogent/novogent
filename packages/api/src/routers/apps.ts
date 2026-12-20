import { folder } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { pageActionNames, runPageAction } from "../bot-calls";
import { appDesk, AppNotFound, AppRefused } from "../apps/desk";
import { appFrameUrl, frameKeyOf } from "../apps/frame";
import { RecordDesk, RecordMoved, RecordNotFound, RecordRefused } from "../apps/records";
import type { Context } from "../context";
import { protectedProcedure, signedInProcedure } from "../index";
import {
  appCallInputSchema,
  appHistorySchema,
  appNameSchema,
  appProblemSchema,
  appRecordInputSchema,
  appRecordSchema,
  appRecordsInputSchema,
  appRecordsPageSchema,
  appSummarySchema,
  openAppSchema,
  publishAppInputSchema,
  publishedAppSchema,
  putAppRecordInputSchema,
  reportAppProblemsInputSchema,
} from "../schemas/apps";

// Company apps (ADR-028): web projects Bots publish from the working folder, opened from the rail in
// a frame that reaches the company only through `apps.call`, as the person looking at it. Every
// person and Bot may publish, change and remove one, since each change is an audit entry an owner
// can undo; nobody approves a publish.

const named = z.object({ name: appNameSchema });

/** A grant key for a server built without one (tests), the same for the life of the process. */
let ownKey: Buffer | null = null;
const keyOf = (context: Context) => context.frameKey ?? (ownKey ??= frameKeyOf(undefined));

/** Runs `work`, answering an app that is not published as `NOT_FOUND`. */
async function published<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AppNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No app by that name is published." });
    throw error;
  }
}

/** Runs a records call, answering its refusals with codes a page and a Bot read. */
async function recorded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await published(work);
  } catch (error) {
    if (error instanceof RecordNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No record by that id." });
    if (error instanceof RecordMoved)
      throw new ORPCError("CONFLICT", {
        message: error.message,
        data: { revision: error.revision },
      });
    if (error instanceof RecordRefused)
      throw new ORPCError("BAD_REQUEST", { message: error.message });
    throw error;
  }
}

/** Whether `action` is one an app's manifest lets it call: named, or in an area it names with `.*`. */
const declared = (actions: readonly string[], action: string) =>
  actions.some((pattern) =>
    pattern.endsWith(".*") ? action.startsWith(pattern.slice(0, -1)) : pattern === action,
  );

const records = (context: Context) => new RecordDesk(context.db);

export const appsRouter = {
  /** Every published app as it stands, by title: what the rail shows. */
  list: protectedProcedure
    .output(z.array(appSummarySchema))
    .handler(({ context }) => appDesk(context.db).list()),

  /** One app as it stands, with what it may call, reach and keep. */
  get: protectedProcedure
    .input(named)
    .output(appSummarySchema)
    .handler(({ context, input }) => published(() => appDesk(context.db).summary(input.name))),

  /** When each version of an app took over, oldest first, and who published it. */
  history: protectedProcedure
    .input(named)
    .output(appHistorySchema)
    .handler(({ context, input }) => appDesk(context.db).history(input.name)),

  /**
   * Publishes the app whose folder in the working folder holds `novogent-app.json` and its built
   * pages: they become the app's next version, on the rail of every person. What the build gets
   * wrong without stopping it comes back as `problems`.
   */
  publish: protectedProcedure
    .input(publishAppInputSchema)
    .output(publishedAppSchema)
    .handler(async ({ context, input }) => {
      try {
        return await appDesk(context.db).publish(
          await context.hermes(),
          context.actor,
          input.folder,
          pageActionNames(),
        );
      } catch (error) {
        if (error instanceof AppRefused)
          throw new ORPCError("BAD_REQUEST", { message: error.message });
        if (error instanceof folder.FolderUnavailable)
          throw new ORPCError("SERVICE_UNAVAILABLE", {
            message: "There is no working folder to publish from.",
          });
        throw error;
      }
    }),

  /** Takes an app off the rail; its records stay, and the change log brings it back. */
  remove: protectedProcedure
    .input(named)
    .output(z.array(appSummarySchema))
    .handler(async ({ context, input }) => {
      const desk = appDesk(context.db);
      await published(() => desk.remove(context.actor, input.name));
      return desk.list();
    }),

  /** What went wrong while people used the app's current version, the latest first. */
  problems: protectedProcedure
    .input(named)
    .output(z.array(appProblemSchema))
    .handler(({ context, input }) => published(() => appDesk(context.db).problems(input.name))),

  /** The address a person's screen opens the app's current version at, signed for a day. */
  open: signedInProcedure
    .input(named)
    .output(openAppSchema)
    .handler(async ({ context, input }) => {
      const row = await appDesk(context.db).current(input.name);
      if (!row) throw new ORPCError("NOT_FOUND", { message: "No app by that name is published." });
      return {
        version: row.id,
        url: appFrameUrl(keyOf(context), row.id),
        title: row.title,
        bot: row.bot,
      };
    }),

  /**
   * Runs an action for an app's page, as the person looking at it: the app's own records, or an
   * action its manifest names that a Bot could run too, never one only an owner does.
   */
  call: signedInProcedure
    .input(appCallInputSchema)
    .output(z.object({ result: z.unknown() }))
    .handler(async ({ context, input }) => {
      const row = await appDesk(context.db).current(input.app);
      if (!row) throw new ORPCError("NOT_FOUND", { message: "No app by that name is published." });
      const own = input.action.startsWith("apps.records.");
      if (!own && !declared(row.actions, input.action))
        throw new ORPCError("FORBIDDEN", {
          message: `${input.action} is not among the actions the app's manifest names.`,
        });
      const given =
        own && typeof input.input === "object" && input.input !== null ? input.input : {};
      const args = own ? { ...given, app: input.app } : input.input;
      return { result: await runPageAction(context, input.action, args) };
    }),

  /** Keeps what went wrong while a person used a version, for its Bot to read with `apps.problems`. */
  report: signedInProcedure
    .input(reportAppProblemsInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      await published(() => appDesk(context.db).report(input.version, input.problems));
      return { ok: true as const };
    }),

  records: {
    /** A page of a collection's records in id order; `next` starts the following page. */
    list: protectedProcedure
      .input(appRecordsInputSchema)
      .output(appRecordsPageSchema)
      .handler(({ context, input }) => recorded(() => records(context).list(input))),

    /** One record with its revision, which a write can be made against. */
    get: protectedProcedure
      .input(appRecordInputSchema)
      .output(appRecordSchema)
      .handler(({ context, input }) => recorded(() => records(context).get(input))),

    /**
     * Writes a record of an app's collection, made with a fresh id when it has none; the data must
     * meet the collection's schema. With `revision`, refused with `CONFLICT` when the record moved
     * on since (0: when it exists). Every write is in the change log, which undoes it.
     */
    put: protectedProcedure
      .input(putAppRecordInputSchema)
      .output(appRecordSchema)
      .handler(({ context, input }) => recorded(() => records(context).put(context.actor, input))),

    /** Removes a record; the change log keeps it, and an undo brings it back. */
    remove: protectedProcedure
      .input(appRecordInputSchema)
      .output(z.object({ removed: z.literal(true) }))
      .handler(async ({ context, input }) => {
        await recorded(() => records(context).remove(context.actor, input));
        return { removed: true as const };
      }),
  },
};
