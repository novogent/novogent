import { memoryKey } from "@novogent/memory";
import { z } from "zod";

import {
  protectedProcedure,
  signedInOwnerProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import { memoryOf } from "../memory/runtime";
import { answerShare, readShare } from "../memory/share-card";
import { chooseShare, newShares, recentShares, seeShares } from "../memory/sharing";
import { memoryKeySchema } from "../schemas/memory";
import {
  answerShareInputSchema,
  shareAskSchema,
  shareChoiceSchema,
  sharedFactSchema,
  shareOutcomeSchema,
} from "../schemas/memory-shares";
import { requestCallInputSchema } from "../schemas/secret-requests";
import { memoryOff, openable, withMemory } from "./memory-service";
import { requestChat } from "./request-chat";

const shares = z.object({ shares: z.array(sharedFactSchema) });
const shareId = z.string().min(1).max(100);

/**
 * The sentences people let others know (ADR-026). Only a person's own device answers a Bot's
 * question or chooses between two facts, so no Bot opens a conversation for the person in it.
 */
export const memoryShareProcedures = {
  /** The question a chat's card stands for: the exact sentence, where a yes puts it, its answer. */
  shareAsk: signedInProcedure
    .input(requestCallInputSchema)
    .output(shareAskSchema)
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const chat = await requestChat(context, input, context.session.user);
      // An answered card says how it went also while memory is off.
      if (!(await memoryOf(context))) return readShare(context, chat, null, input);
      return withMemory(context, errors.MEMORY_OFF, (memory) =>
        readShare(context, chat, memory, input),
      );
    }),

  /** Shares the card's sentence, or keeps it the person's own. The Bot is not told. */
  answerShare: signedInProcedure
    .input(answerShareInputSchema)
    .output(z.object({ outcome: shareOutcomeSchema }))
    .errors(memoryOff)
    .handler(async ({ context, input, errors }) => {
      const chat = await requestChat(context, input, context.session.user);
      return withMemory(context, errors.MEMORY_OFF, async (memory) => ({
        outcome: await answerShare(context, chat, memory, input),
      }));
    }),

  /** What people shared into a memory, newest first, with who said it. */
  shared: protectedProcedure
    .input(z.object({ memory: memoryKeySchema }))
    .output(shares)
    .handler(async ({ context, input }) => {
      const ref = await openable(context, input.memory);
      return { shares: await recentShares(context.db, context.access, memoryKey(ref)) };
    }),

  /** What an owner has not seen yet, and the sentences that wait for their choice. */
  newShares: superadminProcedure
    .output(shares)
    .handler(async ({ context }) => ({ shares: await newShares(context.db) })),

  /** Chooses between a shared fact and the sentence that contradicts it. */
  chooseShare: signedInOwnerProcedure
    .input(z.object({ id: shareId, choice: shareChoiceSchema }))
    .output(z.object({ chosen: z.literal(true) }))
    .errors(memoryOff)
    .handler(({ context, input, errors }) =>
      withMemory(context, errors.MEMORY_OFF, async (memory) => {
        await chooseShare(context.db, memory, context.person.id, input);
        return { chosen: true as const };
      }),
    ),

  /** Marks what an owner read as seen, so it leaves For you. */
  seeShares: signedInOwnerProcedure
    .input(z.object({ ids: z.array(shareId).min(1).max(50) }))
    .output(z.object({ seen: z.literal(true) }))
    .handler(async ({ context, input }) => {
      await seeShares(context.db, input.ids);
      return { seen: true as const };
    }),
};
