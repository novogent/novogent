import { appBackends, folder } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { isPageData, pageActionNames, runPageAction } from "../bot-calls";
import { askModel, AskRefused } from "../apps/ask";
import { opens, readAudience, viewerOf } from "../apps/audience";
import {
  appDesk,
  AppHasNoBackend,
  AppNeedsOwner,
  AppNotFound,
  AppNotTheirs,
  AppRefused,
  AudienceMoved,
} from "../apps/desk";
import { appFrameUrl, bridgeGrant, bridgeGrantHolds, workspaceFrameKey } from "../apps/frame";
import { RecordRefused } from "../apps/collections";
import {
  pageAccess,
  publisherOf,
  requirePublisher,
  requirePublisherOnBot,
  requireWorkingFolder,
} from "../apps/publisher";
import { RecordDesk, RecordMoved, RecordNotFound } from "../apps/records";
import { UploadDesk, UploadNotFound, UploadsFull } from "../apps/uploads";
import type { Context } from "../context";
import { uploadName } from "../files/upload-names";
import { protectedProcedure, signedInProcedure, type Caller } from "../index";
import {
  appAskAnswerSchema,
  appAskInputSchema,
  appAskStateSchema,
  appAudienceStateSchema,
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
  appUploadInputSchema,
  appUploadSchema,
  appUploadsInputSchema,
  appUploadsPageSchema,
  openAppInputSchema,
  openAppSchema,
  openAppUploadInputSchema,
  publishAppInputSchema,
  publishedAppSchema,
  putAppRecordInputSchema,
  putAppUploadInputSchema,
  reportAppProblemsInputSchema,
  restoreAppInputSchema,
  setAppAskLimitsInputSchema,
  setAppAudienceInputSchema,
} from "../schemas/apps";
import { ATTACHMENTS_FOLDER } from "../schemas/files";
import { botsRouter } from "./bots";
import { inFolder, requireUploader } from "./files";

// Company apps (ADR-028): web projects Bots publish from the working folder, opened from the rail in
// a frame that reaches the company only through `apps.call`, with what both the person looking at it
// and the one who published it may see. An app is open to the person who asked for it until they or
// an owner open it to others, and every procedure here asks `apps/audience.ts` before it answers.
// Each change is an audit entry an owner can undo; nobody approves a publish. A server part is the
// exception: Hermes runs its code with the installation's authority, so only an owner's own message
// publishes or changes one.

const named = z.object({ name: appNameSchema });

/**
 * The version a frame's grant was given for. A new publication, a new sign-in or a closed app ends
 * every earlier frame's authority; `version` names an earlier one a screen shows on purpose.
 */
async function frameVersion(
  context: Context & Caller,
  { app, grant, version }: { app: string; grant: string; version?: string },
) {
  const desk = appDesk(context.db);
  const current = await desk.current(app);
  const row = version && version !== current?.id ? await desk.version(version) : current;
  if (
    !current ||
    !row ||
    row.name !== app ||
    row.removed ||
    context.bot ||
    !context.session ||
    !bridgeGrantHolds(workspaceFrameKey(context), row, context.session, grant) ||
    !opens(await readAudience(context.db, app), viewerOf(context))
  )
    throw new ORPCError("FORBIDDEN", { message: "Open the app again." });
  return { row, earlier: row.id !== current.id };
}

/** An earlier version shows the records of today: its page may be too old to write them. */
const readsOnly = () =>
  new ORPCError("FORBIDDEN", {
    message: "This is an earlier version, which only shows its records. Go back to it to use it.",
  });

const ASK_CODES = {
  limit: "TOO_MANY_REQUESTS",
  held: "SERVICE_UNAVAILABLE",
  unavailable: "SERVICE_UNAVAILABLE",
  answer: "BAD_GATEWAY",
} as const;

/** Runs `work`, answering an app that is not published as `NOT_FOUND`. */
async function published<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AppNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No app by that name is published." });
    if (error instanceof AppNotTheirs) throw new ORPCError("FORBIDDEN", { message: error.message });
    throw error;
  }
}

/**
 * Runs a call on the records or files of an app that is open to the caller, answering its refusals
 * with codes a page and a Bot read.
 */
async function recorded<T>(
  context: Context & Caller,
  app: string,
  work: (desk: RecordDesk, files: UploadDesk) => Promise<T>,
): Promise<T> {
  const viewer = viewerOf(context);
  try {
    return await published(async () => {
      await appDesk(context.db).opened(app, viewer);
      return work(new RecordDesk(context.db, viewer), new UploadDesk(context.db, viewer));
    });
  } catch (error) {
    if (error instanceof UploadNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No file by that id." });
    if (error instanceof UploadsFull)
      throw new ORPCError("PAYLOAD_TOO_LARGE", { message: error.message });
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

export const appsRouter = {
  /**
   * The published apps open to the caller, by title: what the menu shows. An owner is also told of
   * those closed to them (`access.opens` false), which they manage and do not read.
   */
  list: protectedProcedure
    .output(z.array(appSummarySchema))
    .handler(({ context }) => appDesk(context.db).list(viewerOf(context))),

  /** One app as it stands, with what it may call, reach and keep. */
  get: protectedProcedure
    .input(named)
    .output(appSummarySchema)
    .handler(({ context, input }) =>
      published(() => appDesk(context.db).summary(input.name, viewerOf(context))),
    ),

  /** When each version of an app took over, oldest first, and who published it. */
  history: protectedProcedure
    .input(named)
    .output(appHistorySchema)
    .handler(({ context, input }) =>
      published(() => appDesk(context.db).history(input.name, viewerOf(context))),
    ),

  /** Who the app is open to and everyone it could be opened to, for its person and the owners. */
  audience: protectedProcedure
    .input(named)
    .output(appAudienceStateSchema)
    .handler(({ context, input }) =>
      published(() => appDesk(context.db).audience(input.name, viewerOf(context))),
    ),

  /**
   * Opens the app to everyone or to chosen people, or closes it again. Its person or an owner does
   * it on their own device: a Bot steered by a text it read must not hand a private app around.
   */
  setAudience: signedInProcedure
    .input(setAppAudienceInputSchema)
    .output(appAudienceStateSchema)
    .handler(async ({ context, input }) => {
      try {
        return await published(() =>
          appDesk(context.db).setAudience(
            context.actor,
            input.name,
            viewerOf(context),
            input.seen,
            input.next,
          ),
        );
      } catch (error) {
        if (error instanceof AudienceMoved)
          throw new ORPCError("CONFLICT", {
            message: "Someone changed this since. Read it again.",
          });
        throw error;
      }
    }),

  /** What an app may spend a day on the model calls its page asks for, and what it spent today. */
  asking: signedInProcedure
    .input(named)
    .output(appAskStateSchema)
    .handler(({ context, input }) =>
      published(() => appDesk(context.db).asking(input.name, viewerOf(context))),
    ),

  /** Changes those limits. Only an owner does, on their own device: a Bot never raises its own spend. */
  setAskLimits: signedInProcedure
    .input(setAppAskLimitsInputSchema)
    .output(appAskStateSchema)
    .handler(({ context, input: { name, ...limits } }) =>
      published(() =>
        appDesk(context.db).setAskLimits(context.actor, name, viewerOf(context), limits),
      ),
    ),

  /**
   * Publishes an app from the working folder as its next version: a folder that holds
   * `novogent-app.json` and its built pages, or one HTML file with the files beside it that it names.
   * A new app is open to the person who asked for it and nobody else. What the build gets wrong
   * without stopping it comes back as `problems`. A new or changed server part is published only
   * while an owner's own message asks for it, and only once Hermes runs it. Whoever may not read the
   * working folder does not publish from it.
   */
  publish: protectedProcedure
    .input(publishAppInputSchema)
    .output(publishedAppSchema)
    .handler(async ({ context, input }) => {
      await requireWorkingFolder(context);
      try {
        return await appDesk(context.db).publish(
          context,
          context.actor,
          input.page === undefined ? { folder: input.folder ?? "" } : { page: input.page },
          pageActionNames(),
          viewerOf(context),
          input.home,
        );
      } catch (error) {
        if (error instanceof AppRefused)
          throw new ORPCError("BAD_REQUEST", { message: error.message });
        if (error instanceof AppNeedsOwner || error instanceof AppNotTheirs)
          throw new ORPCError("FORBIDDEN", { message: error.message });
        if (error instanceof folder.FolderUnavailable)
          throw new ORPCError("SERVICE_UNAVAILABLE", {
            message: "There is no working folder to publish from.",
          });
        throw error;
      }
    }),

  /**
   * Puts an earlier version of an app back as its newest one; the versions between stay. The rules of
   * a publish hold: who may, and an owner's own message for a change to the server part.
   */
  restore: protectedProcedure
    .input(restoreAppInputSchema)
    .output(publishedAppSchema)
    .handler(async ({ context, input }) => {
      try {
        return await published(() =>
          appDesk(context.db).restore(
            context,
            context.actor,
            input.name,
            input.version,
            viewerOf(context),
          ),
        );
      } catch (error) {
        if (error instanceof AppRefused)
          throw new ORPCError("BAD_REQUEST", { message: error.message });
        if (error instanceof AppNeedsOwner)
          throw new ORPCError("FORBIDDEN", { message: error.message });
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
      const viewer = viewerOf(context);
      await published(() => desk.remove(hub, context.actor, input.name, viewer));
      return desk.list(viewer);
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
      const frame =
        input.grant === undefined
          ? null
          : await frameVersion(context, { ...input, grant: input.grant });
      if (frame?.earlier) throw readsOnly();
      // A page no owner published themselves does not speak to the server part as an owner.
      const owner =
        person?.superadmin === true &&
        (frame === null || (await publisherOf(context, frame.row))?.owner === true);
      try {
        return await published(async () => {
          await appDesk(context.db).opened(input.app, viewerOf(context));
          return appDesk(context.db).callBackend(
            await context.hermes(),
            input.app,
            { method: input.method, path: input.path, query: input.query, body: input.body },
            {
              person: person ? { id: person.id, name: person.name, owner } : null,
              bot: context.actor.kind === "bot" ? context.actor.id : null,
            },
            frame?.row.id,
          );
        });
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
    .handler(({ context, input }) =>
      published(() => appDesk(context.db).problems(input.name, viewerOf(context))),
    ),

  /**
   * The address a person's screen opens the app at, signed for a day: its current version, or an
   * earlier one to look at.
   */
  open: signedInProcedure
    .input(openAppInputSchema)
    .output(openAppSchema)
    .handler(async ({ context, input }) => {
      const desk = appDesk(context.db);
      const row = await published(() => desk.opened(input.name, viewerOf(context), input.version));
      return {
        version: row.id,
        earlier: input.version !== undefined && (await desk.current(input.name))?.id !== row.id,
        grant: bridgeGrant(workspaceFrameKey(context), row, context.session),
        url: appFrameUrl(workspaceFrameKey(context), row.id, context.session.session.id),
        title: row.title,
        bot: row.bot,
        fonts: await desk.fonts(row),
      };
    }),

  /**
   * Runs an action for an app's page: the app's own records and files as the person looking at it,
   * or a read of the company its manifest names, with what that person and the version's publisher
   * may both see.
   */
  call: signedInProcedure
    .input(appCallInputSchema)
    .output(z.object({ result: z.unknown() }))
    .handler(async ({ context, input }) => {
      const { row, earlier } = await frameVersion(context, input);
      if (
        earlier &&
        !["apps.records.list", "apps.records.get", "apps.files.list"].includes(input.action)
      )
        throw readsOnly();
      const own = isPageData(input.action);
      if (!own && !declared(row.actions, input.action))
        throw new ORPCError("FORBIDDEN", {
          message: `${input.action} is not among the actions the app's manifest names.`,
        });
      const given =
        own && typeof input.input === "object" && input.input !== null ? input.input : {};
      const args = own ? { ...given, app: input.app } : input.input;
      const access = own
        ? context.access
        : pageAccess(context.access, await requirePublisher(context, row));
      return { result: await runPageAction(context, input.action, args, access) };
    }),

  /**
   * Sends a hidden prompt as the viewer, only to the Bot named by this published version and only
   * while its publisher may talk with that Bot too.
   */
  prompt: signedInProcedure
    .input(appPromptInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input, signal }) => {
      const { row, earlier } = await frameVersion(context, input);
      if (earlier) throw readsOnly();
      context.access.require(row.bot, "message");
      await requirePublisherOnBot(context, row);
      await call(
        botsRouter.send,
        { botId: row.bot, text: `[app ${row.name}] ${input.prompt}`, hidden: true },
        { context, signal, path: ["bots", "send"] },
      );
      return { ok: true as const };
    }),

  /**
   * Answers a question of the app's page with the model of its Bot: no tools, no memory and none of
   * the Bot's conversations. Whoever opens the app may ask, within its daily limits, on a Bot its
   * publisher may talk with.
   */
  ask: signedInProcedure
    .input(appAskInputSchema)
    .output(appAskAnswerSchema)
    .handler(async ({ context, input }) => {
      const { row, earlier } = await frameVersion(context, input);
      if (earlier) throw readsOnly();
      if (!row.ask)
        throw new ORPCError("FORBIDDEN", {
          message: 'The app\'s manifest does not say "ask": true.',
        });
      await requirePublisherOnBot(context, row);
      try {
        return await askModel(
          context,
          { app: row.name, userId: context.session.user.id, bot: row.bot },
          { title: row.title, prompt: input.prompt, schema: input.schema },
        );
      } catch (error) {
        if (error instanceof AskRefused)
          throw new ORPCError(ASK_CODES[error.reason], { message: error.message });
        throw error;
      }
    }),

  /** Keeps what went wrong while a person used a version, for its Bot to read with `apps.problems`. */
  report: signedInProcedure
    .input(reportAppProblemsInputSchema)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      // An earlier version's page is only looked at, so what it cannot do is no problem of the app.
      if ((await frameVersion(context, input)).earlier) return { ok: true as const };
      await published(() => appDesk(context.db).report(input.version, input.problems));
      return { ok: true as const };
    }),

  records: {
    /** A page of a collection's records in id order; `next` starts the following page. */
    list: protectedProcedure
      .input(appRecordsInputSchema)
      .output(appRecordsPageSchema)
      .handler(({ context, input }) => recorded(context, input.app, (desk) => desk.list(input))),

    /** One record with its revision, which a write can be made against. */
    get: protectedProcedure
      .input(appRecordInputSchema)
      .output(appRecordSchema)
      .handler(({ context, input }) => recorded(context, input.app, (desk) => desk.get(input))),

    /**
     * Writes a record of an app's collection, made with a fresh id when it has none; the data must
     * meet the collection's schema. With `revision`, refused with `CONFLICT` when the record moved
     * on since (0: when it exists). Every write is in the change log, which undoes it.
     */
    put: protectedProcedure
      .input(putAppRecordInputSchema)
      .output(appRecordSchema)
      .handler(({ context, input }) =>
        recorded(context, input.app, (desk) => desk.put(context.actor, input)),
      ),

    /** Removes a record; the change log keeps it, and an undo brings it back. */
    remove: protectedProcedure
      .input(appRecordInputSchema)
      .output(z.object({ removed: z.literal(true) }))
      .handler(async ({ context, input }) => {
        await recorded(context, input.app, (desk) => desk.remove(context.actor, input));
        return { removed: true as const };
      }),
  },

  files: {
    /** Keeps a file a person put into the open app, in one of its collections. */
    put: signedInProcedure
      .input(putAppUploadInputSchema)
      .output(appUploadSchema)
      .handler(async ({ context, input }) => {
        if ((await frameVersion(context, input)).earlier) throw readsOnly();
        return recorded(context, input.app, (_, files) => files.put(context.actor, input));
      }),

    /** A kept file with its bytes, for the open app's page; it has no address of its own. */
    open: signedInProcedure
      .input(openAppUploadInputSchema)
      .output(z.instanceof(File))
      .handler(async ({ context, input }) => {
        await frameVersion(context, input);
        return recorded(context, input.app, (_, files) => files.open(input));
      }),

    /** A page of the files kept in a collection; `next` starts the following page. */
    list: protectedProcedure
      .input(appUploadsInputSchema)
      .output(appUploadsPageSchema)
      .handler(({ context, input }) =>
        recorded(context, input.app, (_, files) => files.list(input)),
      ),

    /** Removes a file; an undo in the change log brings it back for 30 days. */
    remove: protectedProcedure
      .input(appUploadInputSchema)
      .output(z.object({ removed: z.literal(true) }))
      .handler(async ({ context, input }) => {
        await recorded(context, input.app, (_, files) => files.remove(context.actor, input));
        return { removed: true as const };
      }),

    /**
     * Copies a kept file into the working folder's attachments and returns its path, for a Bot to
     * read. Every Bot reads that folder, so an app's page cannot ask for it.
     */
    copy: protectedProcedure
      .input(appUploadInputSchema)
      .output(z.object({ path: z.string() }))
      .handler(async ({ context, input }) => {
        requireUploader(context.access);
        const file = await recorded(context, input.app, (_, files) => files.open(input));
        const hub = await context.hermes();
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { path } = await inFolder(() =>
          folder.saveOnce(hub.api, `${ATTACHMENTS_FOLDER}/${uploadName(file.name)}`, bytes),
        );
        return { path };
      }),
  },
};
