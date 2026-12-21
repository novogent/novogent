import { defaultAvatar } from "@novogent/avatar";
import {
  accounts,
  answerStyles,
  botModels,
  display,
  novogentPlugin,
  profiles,
  skillWriting,
  type HermesHub,
} from "@novogent/hermes";
import { eventIterator, ORPCError } from "@orpc/server";
import { z } from "zod";

import { answerStyleOf, storedAnswerStyle } from "../answer-style";
import { followMaking, unseen, type MakeStepper } from "../bot-making";
import { lookRecords, setupRecords, toBot } from "../bot-record";
import type { Context } from "../context";
import { SETUP_SOUL } from "../bot-setup";
import { followPolicy, joinCompany } from "../company/bots";
import { changeInstructions, readTold, recordInstructions } from "../company/instructions";
import { organizationDesk } from "../company/organization";
import { personProcedure, protectedProcedure } from "../index";
import { rosterWatch } from "../live/roster";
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
  type AnswerStyle,
  type BotAvatar,
  type BotDraftInput,
  type BotLook,
  type BotMakeStep,
  type BotSaved,
} from "../schemas/bots";

// The client proposes a profile name when creating a Bot. Later calls must use the Bot ID
// returned by the server, including when a Bot is copied or imported.

const botInput = z.object({ botId: botIdSchema });

/** The Bot as the main Bot's list shows it, or NOT_FOUND. */
async function botOf(hub: HermesHub, id: string) {
  const listed = (await hub.listBots()).find((profile) => profile.name === id);
  if (!listed) throw new ORPCError("NOT_FOUND", { message: "No such Bot." });
  return toBot(listed);
}

/**
 * Writes the name and colour, and the fields asked for: what the Bot is told (its instructions and
 * how it answers) and its purpose. A Hermes that cannot keep the look still leaves a working Bot.
 */
async function saveLook(
  hub: HermesHub,
  id: string,
  draft: {
    name: string;
    hue: number;
    role: string;
    template: string | null;
    soul?: string;
    answerStyle?: AnswerStyle;
    avatar?: BotAvatar;
    /** When its picture was set, or null once taken off; left out, the record stays as it is. */
    image?: number | null;
  },
  fields: { told: boolean; description: boolean },
): Promise<BotLook> {
  const { look } = await profiles.configureProfile(hub, id, {
    uiMeta: (row) => lookRecords(row, draft),
    ...(fields.told && draft.soul !== undefined ? { soul: draft.soul } : {}),
    ...(fields.told && draft.answerStyle
      ? { answerStyle: storedAnswerStyle(draft.answerStyle) }
      : {}),
    ...(fields.description ? { description: draft.role } : {}),
  });
  return look;
}

/**
 * A new Bot's computer starts by itself when the Bot works on it, and its browser opens there. Only
 * on a host that gives Bots a screen: elsewhere a visible browser would open on the host's desktop.
 */
async function computerOnByDefault(hub: HermesHub, id: string): Promise<void> {
  const status = await display.screenStatus(hub.bot(id)).catch(() => null);
  if (status?.supported) await display.setBrowserOnScreen(hub.api, id, true);
}

const refused = (error: unknown): never => {
  if (error instanceof profiles.ProfileRefused) {
    throw new ORPCError("CONFLICT", { message: "Hermes refused this Bot.", cause: error });
  }
  throw error;
};

/**
 * Puts the picture on the Bot, or takes it off for null. Returns the stamp its look records: when
 * it was set, null once taken off, undefined when this Hermes cannot keep pictures.
 */
async function wearImage(
  hub: HermesHub,
  id: string,
  image: string | null,
): Promise<number | null | undefined> {
  const saved = await profiles.setProfileImage(hub, id, image).catch((error: unknown) => {
    if (error instanceof profiles.ProfileImageRefused) {
      throw new ORPCError("BAD_REQUEST", { message: "Hermes did not keep this picture." });
    }
    throw error;
  });
  if (saved === "unavailable") return undefined;
  return image ? Date.now() : null;
}

/** The steps of {@link makeBot}, in its order. */
export const MAKE_STEPS: readonly BotMakeStep[] = ["profile", "look", "model", "company", "finish"];

/**
 * Makes a Bot, telling `at` each step as it starts. It shares the main Bot's model accounts and
 * starts on its model; without a look it wears the one its profile name picks, saved so a longer part list
 * later does not change it. `begun` finishes a Bot whose making a stopped server cut short: its
 * profile is there, and every step after it is safe to repeat.
 */
export async function makeBot(
  context: Pick<Context, "db" | "hermes">,
  input: BotDraftInput & { profileName: string },
  at: MakeStepper = unseen,
  { begun = false }: { begun?: boolean } = {},
): Promise<BotSaved> {
  const hub = await context.hermes();
  const { image: picture, answerStyle, ...fields } = input;
  at("profile");
  if (!begun)
    await profiles
      .createProfile(hub, { name: input.profileName, description: input.role, soul: input.soul })
      .catch(refused);
  // Before anything opens its chat, so its first words already sound like it.
  const styled =
    !answerStyle ||
    (await answerStyles
      .saveAnswerStyle(hub.api, input.profileName, storedAnswerStyle(answerStyle))
      .then(() => true)
      .catch(() => false));
  // The profile exists from here on; a look Hermes cannot keep must not undo it, nor can the
  // picture choice (a drawing service this Bot cannot reach leaves it without pictures). A Bot
  // picture Hermes refuses leaves the drawn look on.
  at("look");
  const image = picture
    ? await wearImage(hub, input.profileName, picture).catch(() => undefined)
    : null;
  const look = await saveLook(
    hub,
    input.profileName,
    {
      ...fields,
      avatar: input.avatar ?? defaultAvatar(input.profileName),
      ...(image ? { image } : {}),
    },
    { told: false, description: false },
  )
    .catch((): BotLook => "unavailable")
    .then((saved): BotLook => ((picture && !image) || !styled ? "unavailable" : saved));
  at("model");
  await accounts.followMain(hub, input.profileName).catch(() => undefined);
  at("company");
  await joinCompany(context.db, hub, input.profileName);
  at("finish");
  await computerOnByDefault(hub, input.profileName).catch(() => undefined);
  void rosterWatch(hub).created(input.profileName);
  return { bot: await botOf(hub, input.profileName), look };
}

/** The steps of a Bot made to set itself up in its chat, in their order. */
const CHAT_MAKE_STEPS: readonly BotMakeStep[] = ["profile", "company", "look", "model", "finish"];

/**
 * Makes a Bot that sets itself up in its own chat, telling `at` each step as it starts. Without
 * Novogent's plugin the Bot cannot set itself up, so its absence refuses before anything is made.
 */
async function makeChatBot(
  context: Pick<Context, "db" | "hermes">,
  input: { profileName: string; name: string; hue: number },
  at: MakeStepper,
): Promise<BotSaved> {
  const hub = await context.hermes();
  at("profile");
  await novogentPlugin.requireInstalled(hub).catch((error: unknown) => {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "Novogent's Hermes plugin is not installed.",
      cause: error,
    });
  });
  await profiles
    .createProfile(hub, { name: input.profileName, description: "", soul: SETUP_SOUL })
    .catch(refused);
  at("company");
  await novogentPlugin.enable(hub, input.profileName);
  await followPolicy(context.db, hub, input.profileName);
  at("look");
  const { look } = await profiles
    .configureProfile(hub, input.profileName, {
      uiMeta: (row) => setupRecords(row, { ...input, avatar: defaultAvatar(input.profileName) }),
    })
    .catch(() => ({ look: "unavailable" as const }));
  at("model");
  await accounts.followMain(hub, input.profileName).catch(() => undefined);
  at("finish");
  await computerOnByDefault(hub, input.profileName).catch(() => undefined);
  void rosterWatch(hub).created(input.profileName);
  return { bot: await botOf(hub, input.profileName), look };
}

const DAY_MS = 86_400_000;
const WEEK_PAGES = 4;
const PAGE_ROWS = 500;

/** Transcript times arrive in seconds; anything already in milliseconds passes through. */
const epochMs = (value: number) => (value < 1e12 ? value * 1000 : value);

export const botAdminRouter = {
  /** One Bot with what it is told and the technical facts its page lists under Details. */
  get: protectedProcedure
    .input(botInput)
    .output(botDetailsSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const bot = await botOf(hub, input.botId);
      const [described, answerStyle, busyInput] = await Promise.all([
        profiles.describeProfile(hub, input.botId),
        answerStyles.readAnswerStyle(hub.api, input.botId),
        profiles.readBusyInput(hub, input.botId).catch(() => null),
      ]);
      return {
        bot: { ...bot, model: described.model ?? bot.model },
        soul: described.soul,
        answerStyle: answerStyleOf(answerStyle),
        provider: described.provider,
        skills: described.skills,
        busyInput,
      };
    }),

  /**
   * Makes a Bot ({@link makeBot}) step by step; it is made to the end when the person leaves. One
   * from a ready-made template comes from `templates.addBot`, which brings what its job needs.
   */
  create: protectedProcedure
    .input(botDraftSchema.omit({ template: true }).extend({ profileName: newProfileNameSchema }))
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
  createByChat: protectedProcedure
    .input(
      botDraftSchema.pick({ name: true, hue: true }).extend({ profileName: newProfileNameSchema }),
    )
    .output(eventIterator(botMakeEventSchema))
    .handler(async function* ({ context, input, signal }) {
      yield* followMaking(CHAT_MAKE_STEPS, (at) => makeChatBot(context, input, at), signal);
    }),

  /**
   * Makes a copy of a Bot under a new name and colour: its instructions and how it answers, its look
   * and picture, settings and know-how, not its memory, chat or messaging channels.
   */
  duplicate: protectedProcedure
    .input(
      botDraftSchema
        .pick({ name: true, hue: true })
        .extend({ botId: botIdSchema, profileName: newProfileNameSchema }),
    )
    .output(botSavedSchema)
    .handler(async ({ context, input }): Promise<BotSaved> => {
      const hub = await context.hermes();
      const source = await botOf(hub, input.botId);
      // Hermes copies what is in the profile's skills folder; a skill stays one for both Bots.
      await skillWriting.shareForNewBot(hub, input.botId);
      await profiles
        .createProfile(hub, {
          name: input.profileName,
          description: source.description,
          cloneFrom: input.botId,
        })
        .catch(refused);
      // Hermes copies the profile's settings, not its picture.
      const picture = source.image ? await profiles.readProfileImage(hub, input.botId) : null;
      const image = picture
        ? await wearImage(hub, input.profileName, picture.data).catch(() => undefined)
        : undefined;
      const look = await saveLook(
        hub,
        input.profileName,
        {
          name: input.name,
          hue: input.hue,
          role: source.description,
          template: source.template,
          // The copy wears the colour picked for it.
          avatar: { ...source.avatar, color: null },
          ...(image ? { image } : {}),
        },
        { told: false, description: false },
      ).catch((): BotLook => "unavailable");
      await joinCompany(context.db, hub, input.profileName);
      void rosterWatch(hub).created(input.profileName);
      return { bot: await botOf(hub, input.profileName), look };
    }),

  /**
   * Saves the editor's fields. What is left out of `soul` (the instructions), `answerStyle` (how it
   * answers) and `image` stays as Hermes holds it. The picture is saved first, so a refused one
   * saves nothing.
   */
  update: protectedProcedure
    .input(
      botDraftSchema.extend({
        botId: botIdSchema,
        soul: z.string().max(BOT_SOUL_MAX).optional(),
      }),
    )
    .output(botSavedSchema)
    .handler(async ({ context, input }): Promise<BotSaved> => {
      const hub = await context.hermes();
      await botOf(hub, input.botId);
      const { image: picture, ...fields } = input;
      const { soul, answerStyle } = input;
      const before =
        soul === undefined && answerStyle === undefined ? null : await readTold(hub, input.botId);
      const image = picture === undefined ? undefined : await wearImage(hub, input.botId, picture);
      const look = await saveLook(
        hub,
        input.botId,
        { ...fields, ...(image !== undefined ? { image } : {}) },
        { told: true, description: true },
      ).then((saved): BotLook =>
        picture !== undefined && image === undefined ? "unavailable" : saved,
      );
      if (before !== null)
        await recordInstructions(context.db, context.actor, input.botId, {
          before,
          after: { soul, answerStyle },
        });
      // Every open roster shows the new name and colour now, not at its next profile read.
      void rosterWatch(hub).refresh();
      organizationDesk(context.db, context.hermes).rosterChanged();
      return { bot: await botOf(hub, input.botId), look };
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
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await botOf(hub, input.botId);
      const changed = await changeInstructions(context.db, hub, context.actor, input.botId, {
        soul: `${input.soul}\n`,
      });
      return { changed };
    }),

  /**
   * Sets how a Bot answers people: its tone, how long its answers are and rules of the person's own
   * on format, language and what to avoid. Read it with `get` first (`answerStyle`) and send all
   * three back, null for a tone or a length nobody chose. Every chat follows it from its next
   * message; the change is in the change log, where a person puts the earlier way back.
   */
  setAnswerStyle: protectedProcedure
    .input(z.object({ botId: botIdSchema, answerStyle: answerStyleSchema }))
    .output(z.object({ changed: z.boolean() }))
    .handler(async ({ context, input: { botId, answerStyle } }) => {
      const hub = await context.hermes();
      await botOf(hub, botId);
      const changed = await changeInstructions(context.db, hub, context.actor, botId, {
        answerStyle,
      });
      return { changed };
    }),

  /** Deletes a Bot with its chat, memory, skills and routines. This cannot be undone. */
  delete: personProcedure
    .input(botInput)
    .output(z.object({ deleted: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const bot = await botOf(hub, input.botId);
      if (bot.isDefault) {
        throw new ORPCError("FORBIDDEN", { message: "The main Bot cannot be deleted." });
      }
      await profiles.deleteProfile(hub, input.botId);
      rosterWatch(hub).forget(input.botId);
      organizationDesk(context.db, context.hermes).rosterChanged();
      return { deleted: true };
    }),

  /** The Bot as a file to keep or bring into another Novogent or Hermes; keys and sign-ins stay here. */
  export: protectedProcedure
    .input(botInput)
    .output(z.object({ file: z.file() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await botOf(hub, input.botId);
      const bytes = await profiles.exportProfile(hub, input.botId);
      return {
        file: new File([bytes], `${input.botId}.tar.gz`, { type: "application/gzip" }),
      };
    }),

  /** Brings in a Bot file under `profileName`, with the name and colour it was exported with. */
  import: protectedProcedure
    .input(z.object({ profileName: newProfileNameSchema, file: z.file().max(BOT_FILE_MAX_BYTES) }))
    .output(botSavedSchema)
    .handler(async ({ context, input }): Promise<BotSaved> => {
      const bytes = new Uint8Array(await input.file.arrayBuffer());
      // Every Bot file is a gzip archive; anything else is refused before Hermes reads it.
      if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
        throw new ORPCError("BAD_REQUEST", { message: "Not a Bot file." });
      }
      const hub = await context.hermes();
      const profileName = await profiles
        .importProfile(hub, bytes, input.profileName)
        .catch(refused);
      await accounts.followMain(hub, profileName).catch(() => undefined);
      await joinCompany(context.db, hub, profileName);
      void rosterWatch(hub).created(profileName);
      return { bot: await botOf(hub, profileName), look: "saved" };
    }),

  /**
   * The week behind the Bot page's "This week": when the person wrote in the Bot Chat over the
   * last seven days, the tools the Bot used there meanwhile, and Hermes's cost rows for 31 days.
   */
  week: protectedProcedure
    .input(botInput)
    .output(botWeekSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const bot = hub.bot(input.botId);
      const since = Date.now() - 8 * DAY_MS;
      const messages: number[] = [];
      const tools = new Map<string, number>();
      let cursor: string | undefined;
      for (let page = 0; page < WEEK_PAGES; page += 1) {
        const { rows, nextCursor } = await bot.history({
          limit: PAGE_ROWS,
          ...(cursor ? { cursor } : {}),
        });
        let older = false;
        for (const row of rows) {
          if (row.timestamp == null) continue;
          const at = epochMs(row.timestamp);
          if (at < since) {
            older = true;
            continue;
          }
          if (row.role === "user" && row.row_kind !== "compaction") messages.push(at);
          if (row.role === "tool" && row.name) tools.set(row.name, (tools.get(row.name) ?? 0) + 1);
        }
        if (older || !nextCursor) break;
        cursor = nextCursor;
      }
      const costs = await botModels.botDailyCosts(hub, input.botId, 31).catch(() => []);
      return {
        messages,
        tools: [...tools].map(([name, count]) => ({ name, count })),
        costs,
      };
    }),
};
