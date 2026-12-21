import { appBackends, folder } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { pageActionNames, runPageAction } from "../bot-calls";
import { appDesk, AppHasNoBackend, AppNeedsOwner, AppNotFound, AppRefused } from "../apps/desk";
import { appFrameUrl, bridgeGrant, bridgeGrantHolds, frameKeyOf } from "../apps/frame";
import { RecordDesk, RecordMoved, RecordNotFound, RecordRefused } from "../apps/records";
import type { Context } from "../context";
import { protectedProcedure, signedInProcedure } from "../index";
import {
  appBackendAnswerSchema,
  appBackendInputSchema,
  appCallInputSchema,
  appHistorySchema,
  appNameSchema,
  appProblemSchema,
  appPromptInputSchema,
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
import { botsRouter } from "./bots";

// Company apps (ADR-028): web projects Bots publish from the working folder, opened from the rail in
// a frame that reaches the company only through `apps.call`, as the person looking at it. Every
// person and Bot may publish, change and remove one, since each change is an audit entry an owner
// can undo; nobody approves a publish. A server part is the exception: Hermes runs its code with the
// installation's authority, so only an owner's own message publishes or changes one.

const named = z.object({ name: appNameSchema });

/** A grant key for a server built without one (tests), the same for the life of the process. */
let ownKey: Buffer | null = null;
const keyOf = (context: Context) => context.frameKey ?? (ownKey ??= frameKeyOf(undefined));

/** A new publication or a new sign-in invalidates every earlier frame's authority. */
async function frameVersion(context: Context, app: string, grant: string) {
  const row = await appDesk(context.db).current(app);
  if (
    !row ||
    context.bot ||
    !context.session ||
    !bridgeGrantHolds(keyOf(context), row, context.session, grant)
  )
    throw new ORPCError("FORBIDDEN", { message: "Open the app again." });
  return row;
}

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
   * wrong without stopping it comes back as `problems`. A new or changed server part is published
   * only while an owner's own message asks for it, and only once Hermes runs it.
   */
  publish: protectedProcedure
    .input(publishAppInputSchema)
    .output(publishedAppSchema)
    .handler(async ({ context, input }) => {
      try {
        return await appDesk(context.db).publish(
          context,
          context.actor,
          input.folder,
          pageActionNames(),
          { owner: context.person?.superadmin === true, home: input.home },
        );
      } catch (error) {
        if (error instanceof AppRefused)
          throw new ORPCError("BAD_REQUEST", { message: error.message });
        if (error instanceof AppNeedsOwner)
          throw new ORPCError("FORBIDDEN", { message: error.message });
        if (error instanceof folder.FolderUnavailable)
          throw new ORPCError("SERVICE_UNAVAILABLE", {
            message: "There is no working folder to publish from.",
          });
        throw error;
      }
    }),

  /**
   * Takes an app off the rail and its server part out of Hermes; its records stay, and the change
   * log brings it back.
   */
  remove: protectedProcedure
    .input(named)
    .output(z.array(appSummarySchema))
    .handler(async ({ context, input }) => {
      const desk = appDesk(context.db);
      const hub = await context.hermes();
      await published(() => desk.remove(hub, context.actor, input.name));
      return desk.list();
    }),

  /**
   * Calls the app's server part, as the person the call is made for (`X-Novogent-Person`, with the
   * calling Bot as `X-Novogent-Bot`); its answer comes back with its status, whatever it is. An
   * answer of 500 or more is kept among the app's problems.
   */
  backend: protectedProcedure
    .input(appBackendInputSchema)
    .output(appBackendAnswerSchema)
    .handler(async ({ context, input }) => {
      const person = context.person;
      const version =
        input.grant === undefined
          ? undefined
          : (await frameVersion(context, input.app, input.grant)).id;
      try {
        return await published(async () =>
          appDesk(context.db).callBackend(
            await context.hermes(),
            input.app,
            { method: input.method, path: input.path, query: input.query, body: input.body },
            {
              person: person
                ? { id: person.id, name: person.name, owner: person.superadmin === true }
                : null,
              bot: context.actor.kind === "bot" ? context.actor.id : null,
            },
            version,
          ),
        );
      } catch (error) {
        if (error instanceof AppHasNoBackend)
          throw new ORPCError("NOT_FOUND", { message: "The app has no server part." });
        if (error instanceof appBackends.AppBackendTimeout)
          throw new ORPCError("GATEWAY_TIMEOUT", { message: error.message });
        throw error;
      }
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
        grant: bridgeGrant(keyOf(context), row, context.session),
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
      const row = await frameVersion(context, input.app, input.grant);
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

  /** Sends a hidden prompt as the viewer, only to the Bot named by this published version. */
  prompt: signedInProcedure
    .input(appPromptInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input, signal }) => {
      const row = await frameVersion(context, input.app, input.grant);
      await call(
        botsRouter.send,
        { botId: row.bot, text: `[app ${row.name}] ${input.prompt}`, hidden: true },
        { context, signal, path: ["bots", "send"] },
      );
      return { ok: true as const };
    }),

  /** Keeps what went wrong while a person used a version, for its Bot to read with `apps.problems`. */
  report: signedInProcedure
    .input(reportAppProblemsInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      const row = await frameVersion(context, input.app, input.grant);
      if (row.id !== input.version) throw new ORPCError("FORBIDDEN");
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
