import {
  accessChanged,
  AccessConflict,
  AccessTargetNotFound,
  isOwner,
  readChannelReaders,
  readGrants,
  readLinks,
  writeAccessIn,
  writeLinkIn,
  writeReaderIn,
} from "@novogent/auth/bot-access";
import { readLimits, writeReachIn } from "@novogent/auth/bot-reach";
import type { Database } from "@novogent/db";
import type { Tx } from "@novogent/db/audit";

import { requireApart } from "../company/apart";
import { signedInOwnerProcedure, superadminProcedure } from "../index";
import {
  accessStateSchema,
  setAccessInputSchema,
  setLinkInputSchema,
  setReachInputSchema,
  setReaderInputSchema,
  type AccessState,
} from "../schemas/bot-access";

// Who works with which Bot and which Bots write to each other (ADR-029), as Organization edits it.
// An owner reads all of it; only an owner on their own device changes it.

const state = async (db: Database): Promise<AccessState> => ({
  grants: await readGrants(db),
  links: await readLinks(db),
  limits: await readLimits(db),
  readers: await readChannelReaders(db),
});

async function change(
  db: Database,
  errors: { NOT_FOUND: () => Error; CONFLICT: () => Error },
  write: (tx: Tx) => Promise<string | null>,
): Promise<AccessState> {
  const wrote = await db.transaction(write, { behavior: "immediate" }).catch((error: unknown) => {
    if (error instanceof AccessTargetNotFound) throw errors.NOT_FOUND();
    if (error instanceof AccessConflict) throw errors.CONFLICT();
    throw error;
  });
  if (wrote) accessChanged(db);
  return state(db);
}

const ERRORS = { NOT_FOUND: {}, CONFLICT: { status: 409 } } as const;

export const botAccessRouter = {
  state: superadminProcedure.output(accessStateSchema).handler(({ context }) => state(context.db)),

  /** Sets exactly what a person may do with a Bot; no right takes the Bot away from them. */
  set: signedInOwnerProcedure
    .input(setAccessInputSchema)
    .output(accessStateSchema)
    .errors(ERRORS)
    .handler(async ({ context, input: { userId, botId, rights, expected }, errors }) => {
      const next = await change(context.db, errors, async (tx) => {
        // An owner has every right on every Bot, so a list that still offered these is out of date.
        if (await isOwner(tx, userId)) throw new AccessConflict();
        return writeAccessIn(tx, context.actor, { userId, botId }, rights, { expected });
      });
      // Ahead of the second person's first message, which waits for it and is refused without it.
      void requireApart(context, botId).catch(() => undefined);
      return next;
    }),

  /** Sets what a Bot may use in conversations; its routines and cards keep everything. */
  setReach: signedInOwnerProcedure
    .input(setReachInputSchema)
    .output(accessStateSchema)
    .errors(ERRORS)
    .handler(async ({ context, input: { botId, reach, expected }, errors }) => {
      const next = await change(context.db, errors, (tx) =>
        writeReachIn(tx, context.actor, botId, reach, { expected }),
      );
      // A turn that runs now follows it as soon as Hermes has it; the next one waits for that.
      void requireApart(context, botId).catch(() => undefined);
      return next;
    }),

  /** Lets a person read what others write to a Bot in messaging apps, or stops it. */
  setReader: signedInOwnerProcedure
    .input(setReaderInputSchema)
    .output(accessStateSchema)
    .errors(ERRORS)
    .handler(({ context, input: { userId, botId, allowed, expected }, errors }) =>
      change(context.db, errors, async (tx) => {
        if (await isOwner(tx, userId)) throw new AccessConflict();
        return writeReaderIn(tx, context.actor, { userId, botId }, allowed, { expected });
      }),
    ),

  /** Lets one Bot write to another, or stops it; the other direction stays as it is. */
  setLink: signedInOwnerProcedure
    .input(setLinkInputSchema)
    .output(accessStateSchema)
    .errors(ERRORS)
    .handler(({ context, input: { from, to, allowed, expected }, errors }) =>
      change(context.db, errors, (tx) =>
        writeLinkIn(tx, context.actor, { from, to }, allowed, { expected }),
      ),
    ),
};
