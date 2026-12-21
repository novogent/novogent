import { templates, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { answerStyleOf } from "../answer-style";
import { personProcedure, protectedProcedure } from "../index";
import { BOT_SOUL_MAX, botIdSchema, botSavedSchema } from "../schemas/bots";
import {
  installTemplateInputSchema,
  newTemplateShareSchema,
  shareTemplateInputSchema,
  templateLinkSchema,
  templatePreviewSchema,
  templateShareSchema,
  templateSourcesSchema,
} from "../schemas/templates";
import { readLink } from "../templates/link";
import { listShares, shareTemplate, stopShare } from "../templates/shares";
import { makeBot } from "./bot-admin";
import { readyMadeRouter } from "./ready-made";

// The ready-made templates (./ready-made), and Bot templates by link (Hermes rung 1: a profile
// distribution, installed by `hermes profile install`). Every signed-in person may share and
// install, as they may shape every Bot; a shared link is a record anyone here sees on the Bot and
// stops.

const TEMPLATE_ERRORS = {
  NOT_A_TEMPLATE: { status: 422 },
  TEMPLATE_TOO_BIG: { status: 413 },
  TEMPLATE_UNREACHABLE: { status: 502 },
  TEMPLATE_GONE: { status: 410 },
  UNKNOWN_PART: { status: 422 },
} as const;

type TemplateErrors = { [Code in keyof typeof TEMPLATE_ERRORS]: () => Error };

/** A template that cannot be read or made, as the procedure's own error. */
function refusal(error: unknown, errors: TemplateErrors): never {
  if (error instanceof templates.TemplateError) {
    switch (error.problem) {
      case "not-template":
        throw errors.NOT_A_TEMPLATE();
      case "too-big":
        throw errors.TEMPLATE_TOO_BIG();
      case "unreachable":
        throw errors.TEMPLATE_UNREACHABLE();
      case "gone":
        throw errors.TEMPLATE_GONE();
      case "unknown-part":
        throw errors.UNKNOWN_PART();
    }
  }
  throw error;
}

async function knownBot(hub: HermesHub, botId: string): Promise<void> {
  if (!(await hub.listBots()).some((profile) => profile.name === botId)) {
    throw new ORPCError("NOT_FOUND", { message: "No such Bot." });
  }
}

const botInput = z.object({ botId: botIdSchema });

export const templatesRouter = {
  ...readyMadeRouter,

  /** What the Bot can share: its instructions, the skills it wrote or installed, its routines. */
  sources: protectedProcedure
    .input(botInput)
    .output(templateSourcesSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await knownBot(hub, input.botId);
      const { instructions, skills, routines } = await templates.templateSources(hub, input.botId);
      return { instructions, skills, routines };
    }),

  /** The Bot's open template links. */
  shares: protectedProcedure
    .input(botInput)
    .output(z.array(templateShareSchema))
    .handler(({ context, input }) => listShares(context.db, input.botId)),

  /** Shares the chosen parts of the Bot as a template; the answer carries the link's token once. */
  share: personProcedure
    .input(shareTemplateInputSchema)
    .output(newTemplateShareSchema)
    .errors(TEMPLATE_ERRORS)
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes();
      await knownBot(hub, input.botId);
      return shareTemplate(context.db, hub, context.person.id, input).catch((error: unknown) =>
        refusal(error, errors),
      );
    }),

  /** Closes a template link; whoever has it can no longer read it. */
  stop: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(z.object({ stopped: z.boolean() }))
    .handler(async ({ context, input }) => ({ stopped: await stopShare(context.db, input.id) })),

  /** Reads the template behind a link, every part whole, so a person reviews it before installing. */
  read: protectedProcedure
    .input(z.object({ link: templateLinkSchema }))
    .output(templatePreviewSchema)
    .errors(TEMPLATE_ERRORS)
    .handler(async ({ input, errors }) => {
      try {
        const { source, files, others } = await readLink(input.link);
        const template = templates.readTemplate(files, others);
        return {
          source,
          name: template.name,
          description: template.description,
          instructions: template.instructions,
          answerStyle: answerStyleOf(template.answerStyle),
          skills: template.skills.map(({ name, description, files: own }) => ({
            name,
            description,
            files: own,
          })),
          routines: template.routines,
          leftOut: template.leftOut,
        };
      } catch (error) {
        return refusal(error, errors);
      }
    }),

  /**
   * Creates `profileName` from the template at `link` with the parts the person kept: its
   * instructions as the Bot's own, then the skills and routines through Hermes's installer, the
   * routines paused. `partsInstalled` is false when the Bot was made but its parts did not arrive.
   */
  install: protectedProcedure
    .input(installTemplateInputSchema)
    .output(botSavedSchema.extend({ partsInstalled: z.boolean() }))
    .errors(TEMPLATE_ERRORS)
    .handler(async ({ context, input, errors }) => {
      let files: templates.TemplateFile[];
      let template: templates.BotTemplate;
      try {
        const read = await readLink(input.link);
        files = read.files;
        template = templates.readTemplate(read.files, read.others);
      } catch (error) {
        return refusal(error, errors);
      }
      const skills = new Set(template.skills.map((skill) => skill.name));
      const routines = new Set(template.routines.map((routine) => routine.id));
      if (
        !input.skills.every((name) => skills.has(name)) ||
        !input.routines.every((id) => routines.has(id))
      ) {
        throw errors.UNKNOWN_PART();
      }
      // Hermes reads the whole SOUL into every turn; a Bot's own is held to the editor's limit.
      if (input.instructions && (template.instructions?.length ?? 0) > BOT_SOUL_MAX) {
        throw errors.TEMPLATE_TOO_BIG();
      }
      const saved = await makeBot(context, {
        profileName: input.profileName,
        name: input.name,
        hue: input.hue,
        role: input.role,
        soul: input.instructions ? (template.instructions ?? "") : "",
        ...(input.instructions ? { answerStyle: answerStyleOf(template.answerStyle) } : {}),
        template: null,
      });
      const hub = await context.hermes();
      const partsInstalled = await templates
        .installTemplate(hub, saved.bot.profileName, files, input)
        .then(() => true)
        .catch((error: unknown) => {
          // The person is told the parts did not arrive; the server's log keeps why.
          // @allow-console
          console.error(
            "Installing a template's skills and routines failed:",
            error instanceof Error ? error.message : "unknown error",
          );
          return false;
        });
      return { ...saved, partsInstalled };
    }),
};
