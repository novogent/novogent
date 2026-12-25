import { eventIterator, ORPCError } from "@orpc/server";
import { z } from "zod";
import type { Access } from "../access/access";
import { askerOf, standingOf } from "../access/authority";
import { onOwnDevice } from "../access/own-device";
import { followMaking } from "../bot-making";
import { changeInstructions, recordInstructions } from "../company/instructions";
import { conversationFor } from "../company/conversations";
import { activeBinding, BindingError } from "../company/bindings";
import { decisionDesk } from "../company/decisions";
import {
  DepartureNotFound,
  forgetDeparture,
  moveWork,
  openDepartures,
  recordDeparture,
  settleDeparture,
} from "../company/departures";
import { ruleDesk } from "../company/rules";
import { runProfile, showProfile } from "../company/profile-dispatch";
import { editDraft } from "../company/profile-actions";
import {
  MAKE_STEPS,
  CHAT_MAKE_STEPS,
  makeBot,
  provisionBot,
  exportBot,
  reviewArrival,
} from "../company/provision";
import { startersOf } from "../company/starters";
import { installationChoiceSchema } from "../schemas/enrollment";
import { startersSchema } from "../schemas/starters";
import { templateLanguageSchema } from "../schemas/template-format";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import {
  answerStyleSchema,
  BOT_FILE_MAX_BYTES,
  BOT_SOUL_MAX,
  botDetailsSchema,
  botDraftSchema,
  botIdSchema,
  botMakeEventSchema,
  botSavedSchema,
  botWeekSchema,
  newProfileNameSchema,
  type BotSaved,
} from "../schemas/bots";

// The client proposes a profile name when creating a Bot. Later calls must use the Bot ID
// returned by the server, including when a Bot is copied or imported.

const botInput = z.object({ botId: botIdSchema });

const destination = { home: installationChoiceSchema, profileName: newProfileNameSchema };

/** Names every file a Bot from elsewhere brings, as `reviewCopy` or `reviewFile` showed them. */
const arrivalDigest = z.string().regex(/^[0-9a-f]{64}$/);
const botFile = z.file().max(BOT_FILE_MAX_BYTES);
const arrivalSchema = z.object({
  digest: arrivalDigest,
  /** The files that tell the Bot who it is and how it works. */
  instructions: z.array(z.object({ file: z.string(), text: z.string() })),
  skills: z.array(z.object({ name: z.string(), description: z.string() })),
  /** Every file that comes in, by its path in the profile. */
  files: z.array(z.string()),
});
/** Whether a call says that somebody read what the Bot brings. */
const vouches = (input: unknown) =>
  typeof input === "object" && input !== null && Reflect.get(input, "reviewed") !== undefined;

function requireOwnersWork(access: Access): void {
  if (!access.ownersWork)
    throw new ORPCError("FORBIDDEN", {
      message: "Only an owner, or a routine or card an owner set, moves a deleted Bot's work.",
    });
}

export const botAdminRouter = {
  /**
   * One Bot with what it is told and the technical facts its page lists under Details. `language` is
   * the one the starters of its template are read in; English without it.
   */
  get: protectedProcedure
    .input(botInput.extend({ language: templateLanguageSchema.default("en") }))
    .output(botDetailsSchema)
    .handler(async ({ context, input, signal }) => {
      const { result, binding } = await runProfile(context, input.botId, { op: "details" }, signal);
      if (result.op !== "details") throw new BindingError("mismatch");
      const { model, ...details } = result.details;
      const bot = await showProfile(context, binding);
      return {
        ...details,
        starters: startersOf(context, binding, input.language),
        bot: { ...bot, model: model ?? bot.model },
      };
    }),

  /**
   * Makes a Bot ({@link makeBot}) step by step; it is made to the end when the person leaves. One
   * from a ready-made template comes from `templates.addBot`, which brings what its job needs.
   */
  create: personProcedure
    .input(botDraftSchema.omit({ template: true }).extend(destination))
    .output(eventIterator(botMakeEventSchema))
    .handler(async function* ({ context, input, signal }) {
      yield* followMaking(
        MAKE_STEPS,
        (at) => makeBot(context, { ...input, template: null }, at),
        signal,
      );
    }),

  /**
   * Makes a Bot that sets itself up in its own chat, step by step: it asks what it should do,
   * proposes a name, title, instructions and routines, and sets them up once the person agrees.
   * `name` and `hue` are what it shows until then.
   */
  createByChat: personProcedure
    .input(botDraftSchema.pick({ name: true, hue: true }).extend(destination))
    .output(eventIterator(botMakeEventSchema))
    .handler(async function* ({ context, input, signal }) {
      yield* followMaking(
        CHAT_MAKE_STEPS,
        (at) =>
          provisionBot(
            context,
            input,
            { mode: "chat", draft: { name: input.name, hue: input.hue } },
            at,
          ),
        signal,
      );
    }),

  /** What a copy of this Bot brings to another computer: its instructions, skills and files. */
  reviewCopy: superadminProcedure
    .input(botInput)
    .output(arrivalSchema)
    .handler(({ context, input, signal }) =>
      reviewArrival(context, { botId: input.botId }, signal),
    ),

  /** What a Bot file brings: its instructions, skills and files. Nothing of it is kept. */
  reviewFile: superadminProcedure
    .input(z.object({ file: botFile }))
    .output(arrivalSchema)
    .handler(async ({ context, input }) =>
      reviewArrival(context, { bytes: new Uint8Array(await input.file.arrayBuffer()) }),
    ),

  /**
   * Makes a copy of a Bot under a new name and colour: its instructions and how it answers, its look
   * and picture, settings and know-how, not its memory, chat or messaging channels. Another computer
   * may have written what its Bot brings, so a copy from there needs `reviewed`: the digest of what
   * an owner read with `reviewCopy`. A Bot that vouched for that text would be judging it itself.
   */
  duplicate: superadminProcedure
    .use(onOwnDevice("/bots/$botId", { when: vouches }))
    .input(
      botDraftSchema
        .pick({ name: true, hue: true })
        .extend({ botId: botIdSchema, ...destination, reviewed: arrivalDigest.optional() }),
    )
    .output(botSavedSchema)
    .handler(async ({ context, input }) => {
      const { home, profileName, reviewed, ...draft } = input;
      const saved = await provisionBot(
        context,
        { home, profileName },
        { mode: "duplicate", draft, reviewed },
      );
      await ruleDesk(context.db).copyBot(context.actor, draft.botId, saved.bot.id);
      return saved;
    }),

  /**
   * Saves the editor's fields. What is left out of `soul` (the instructions), `answerStyle` (how it
   * answers), `starters` and `image` stays as Hermes holds it.
   * The picture is saved first, so a refused one saves nothing.
   */
  update: protectedProcedure
    .input(editDraft.extend({ botId: botIdSchema }))
    .output(botSavedSchema)
    .handler(async ({ context, input, signal }): Promise<BotSaved> => {
      const { botId, ...draft } = input;
      const { result, binding } = await runProfile(context, botId, { op: "edit", draft }, signal);
      if (result.op !== "edit") throw new BindingError("mismatch");
      if (result.change) await recordInstructions(context.db, context.actor, botId, result.change);
      return { bot: await showProfile(context, binding), look: result.look };
    }),

  /**
   * Replaces a Bot's instructions (its SOUL.md): who it is, what it keeps and how it works. Read
   * them with `get` first and send the whole text back with the change made. How it talks is
   * `setAnswerStyle`. The change is in the change log, where a person puts the earlier
   * instructions back.
   */
  setInstructions: protectedProcedure
    .input(z.object({ botId: botIdSchema, soul: z.string().trim().min(1).max(BOT_SOUL_MAX) }))
    .output(z.object({ changed: z.boolean() }))
    .handler(async ({ context, input }) => ({
      changed: await changeInstructions(context, context.actor, input.botId, {
        soul: `${input.soul}\n`,
      }),
    })),

  /**
   * Sets how a Bot answers people: its tone, how long its answers are and rules of the person's own
   * on format, language and what to avoid. Read it with `get` first (`answerStyle`) and send all
   * three back, null for a tone or a length nobody chose. Every chat follows it from its next
   * message; the change is in the change log, where a person puts the earlier way back.
   */
  setAnswerStyle: protectedProcedure
    .input(z.object({ botId: botIdSchema, answerStyle: answerStyleSchema }))
    .output(z.object({ changed: z.boolean() }))
    .handler(async ({ context, input }) => ({
      changed: await changeInstructions(context, context.actor, input.botId, {
        answerStyle: input.answerStyle,
      }),
    })),

  /**
   * Sets the ways to start a chat with a Bot, at most three: what each button says and the whole
   * message it puts in the box, in the language of the people who use it. Read them with `get` first
   * and send the whole list back; null goes back to those of its template. The change is in the
   * change log, where a person puts the earlier ones back.
   */
  setStarters: protectedProcedure
    .input(z.object({ botId: botIdSchema, starters: startersSchema.nullable() }))
    .output(z.object({ changed: z.boolean() }))
    .handler(async ({ context, input }) => ({
      changed: await changeInstructions(context, context.actor, input.botId, {
        starters: input.starters,
      }),
    })),

  /**
   * Deletes a Bot with its chat, memory and skills. This cannot be undone. Its routines, open cards
   * and team go to `successor`; without one, a card gives its lead or the main Bot what is left to
   * hand on, and `moveWork` does it. The owners are told either way.
   */
  delete: superadminProcedure
    .input(botInput.extend({ successor: botIdSchema.optional() }))
    .output(
      z.object({
        deleted: z.boolean(),
        /** What went to the successor; null without one. */
        moved: z.object({ routines: z.number(), cards: z.number() }).nullable(),
      }),
    )
    .handler(async ({ context, input, signal }) => {
      const { botId, successor } = input;
      if (successor === botId)
        throw new ORPCError("BAD_REQUEST", { message: "Name another Bot to take its work over." });
      if (successor) await activeBinding(context.db, successor);
      await recordDeparture(context, botId, askerOf(context), successor ?? null);
      try {
        await runProfile(context, botId, { op: "delete" }, signal);
      } catch (error) {
        await forgetDeparture(context.db, botId);
        throw error;
      }
      decisionDesk(context).ruleChanged(await ruleDesk(context.db).forgetBot(botId));
      // The Bot is gone by now; what could not be moved at once, the server's own look tries again.
      const moved = await settleDeparture(context, context.actor, botId, successor ?? null).catch(
        () => null,
      );
      return {
        deleted: true,
        moved: moved && { routines: moved.routines, cards: moved.cards },
      };
    }),

  /** The Bots that were deleted and whose routines no Bot has taken over, with the routines' names. */
  departures: protectedProcedure
    .output(
      z.array(
        z.object({
          botId: botIdSchema,
          name: z.string(),
          leftAt: z.number(),
          routines: z.array(z.string()),
        }),
      ),
    )
    .handler(({ context }) => {
      requireOwnersWork(context.access);
      return openDepartures(context.db);
    }),

  /**
   * Moves the routines, open cards and team of a deleted Bot to the Bot `to`. Each routine runs for the
   * person it ran for before. `left` says what was not carried over; a repeat goes on from there.
   */
  moveWork: protectedProcedure
    .input(botInput.extend({ to: botIdSchema }))
    .output(z.object({ routines: z.number(), cards: z.number(), left: z.array(z.string()) }))
    .handler(async ({ context, input }) => {
      requireOwnersWork(context.access);
      await activeBinding(context.db, input.to);
      return moveWork(context, context.actor, input.botId, input.to, standingOf(context)).catch(
        (error: unknown) => {
          if (error instanceof DepartureNotFound) throw new ORPCError("NOT_FOUND");
          throw error;
        },
      );
    }),

  /** The Bot as a file to keep or bring into another Novogent or Hermes; keys and sign-ins stay here. */
  export: superadminProcedure
    .input(botInput)
    .output(z.object({ file: z.file() }))
    .handler(async ({ context, input, signal }) => {
      const { bytes, name } = await exportBot(context, input.botId, signal);
      return {
        file: new File([bytes], `${name}.tar.gz`, { type: "application/gzip" }),
      };
    }),

  /**
   * Brings in a Bot file under `profileName`, with the name and colour it was exported with, once an
   * owner read what it brings: `reviewed` is the digest `reviewFile` gave for the same file.
   */
  import: superadminProcedure
    .input(z.object({ ...destination, file: botFile, reviewed: arrivalDigest.optional() }))
    .output(botSavedSchema)
    .handler(async ({ context, input }): Promise<BotSaved> => {
      const bytes = new Uint8Array(await input.file.arrayBuffer());
      return provisionBot(context, input, { mode: "import", bytes, reviewed: input.reviewed });
    }),

  /**
   * The week behind the Bot page's "This week": when the caller wrote in their chat over the last
   * seven days, the tools the Bot used there meanwhile, and Hermes's cost rows for 31 days. Without
   * a chat of their own they read the costs alone.
   */
  week: protectedProcedure
    .input(botInput)
    .output(botWeekSchema)
    .handler(async ({ context, input, signal }) => {
      const { access } = context;
      const { botId } = input;
      const chat =
        access.person && access.may(botId, "message")
          ? { topic: await conversationFor(context, botId, access.person.id, null) }
          : null;
      const { result } = await runProfile(context, botId, { op: "week", chat }, signal);
      if (result.op !== "week") throw new BindingError("mismatch");
      return result.week;
    }),
};
