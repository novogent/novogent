import { templates } from "@novogent/hermes";
import { z } from "zod";

import { answerStyleOf } from "../answer-style";
import { runTemplateAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { makeBot } from "../company/provision";
import { selectedTemplateFiles, templateDigest } from "../company/template-actions";
import { superadminProcedure } from "../index";
import { BOT_SOUL_MAX, botIdSchema, botSavedSchema } from "../schemas/bots";
import { wholeStarters } from "../schemas/starters";
import {
  installTemplateInputSchema,
  newTemplateShareSchema,
  privateFindSchema,
  reviewTemplateInputSchema,
  shareTemplateInputSchema,
  templateLinkSchema,
  templatePreviewSchema,
  templateShareSchema,
  templateSourcesSchema,
} from "../schemas/templates";
import { readLink } from "../templates/link";
import {
  DetailsUndecided,
  listShares,
  reviewTemplate,
  shareTemplate,
  stopShare,
} from "../templates/shares";
import { readyMadeRouter } from "./ready-made";

// The ready-made templates (./ready-made), and Bot templates by link (Hermes rung 1: a profile
// distribution, installed by `hermes profile install`). Sharing and installing are an owner's; a
// shared link is a record every owner sees on the Bot and stops. Whoever runs the link decides what
// it answers each time, so an install is held to the content that was read.

const TEMPLATE_ERRORS = {
  TEMPLATE_CHANGED: { status: 409 },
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

const botInput = z.object({ botId: botIdSchema });

export const templatesRouter = {
  ...readyMadeRouter,

  /** What the Bot can share: its instructions, the skills it wrote or installed, its routines. */
  sources: superadminProcedure
    .input(botInput)
    .output(templateSourcesSchema)
    .handler(async ({ context, input }) => {
      const reply = await runTemplateAction(context, input.botId, { op: "sources" });
      if (reply.op !== "sources") throw new BindingError("mismatch");
      return reply.value;
    }),

  /** The Bot's open template links. */
  shares: superadminProcedure
    .input(botInput)
    .output(z.array(templateShareSchema))
    .handler(({ context, input }) => listShares(context.db, input.botId)),

  /** The keys, addresses, numbers, folders and known names the chosen parts say, each in place. */
  review: superadminProcedure
    .input(reviewTemplateInputSchema)
    .output(z.array(privateFindSchema))
    .errors(TEMPLATE_ERRORS)
    .handler(({ context, input, errors }) =>
      reviewTemplate(context, input).catch((error: unknown) => refusal(error, errors)),
    ),

  /**
   * Shares the chosen parts of the Bot as a template, with each find of `review` replaced or kept as
   * its owner chose; the answer carries the link's token once.
   */
  share: superadminProcedure
    .input(shareTemplateInputSchema)
    .output(newTemplateShareSchema)
    .errors({
      ...TEMPLATE_ERRORS,
      DETAILS_UNDECIDED: {
        status: 409,
        message:
          "The shared parts say private details without a choice, or a key that has to be replaced. Read them with templates.review and send one choice for each.",
      },
    })
    .handler(({ context, input, errors }) =>
      shareTemplate(context, context.person.id, input).catch((error: unknown) => {
        if (error instanceof DetailsUndecided) throw errors.DETAILS_UNDECIDED();
        return refusal(error, errors);
      }),
    ),

  /** Closes a template link; whoever has it can no longer read it. */
  stop: superadminProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(z.object({ stopped: z.boolean() }))
    .handler(async ({ context, input }) => ({ stopped: await stopShare(context.db, input.id) })),

  /** Reads the template behind a link, every part whole, so a person reviews it before installing. */
  read: superadminProcedure
    .input(z.object({ link: templateLinkSchema }))
    .output(templatePreviewSchema)
    .errors(TEMPLATE_ERRORS)
    .handler(async ({ input, errors }) => {
      try {
        const { source, files, others, replaced } = await readLink(input.link);
        const whole = selectedTemplateFiles(files);
        const template = templates.readTemplate(whole, [
          ...others,
          ...files.map(({ path }) => path.split("/")[0] ?? ""),
        ]);
        return {
          source,
          name: template.name,
          description: template.description,
          instructions: template.instructions,
          answerStyle: answerStyleOf(template.answerStyle),
          starters: wholeStarters(template.starters),
          skills: template.skills.map(({ name, description, files: own }) => ({
            name,
            description,
            files: own,
          })),
          routines: template.routines,
          leftOut: template.leftOut,
          replaced,
          digest: templateDigest(whole),
        };
      } catch (error) {
        return refusal(error, errors);
      }
    }),

  /**
   * Creates `profileName` from the template at `link`, when it still holds what `read` showed, with
   * the parts the person kept: its instructions as the Bot's own, then the skills and routines
   * through Hermes's installer, the routines paused. `partsInstalled` is false when the Bot was made
   * but its parts did not arrive.
   */
  install: superadminProcedure
    .input(installTemplateInputSchema)
    .output(botSavedSchema.extend({ partsInstalled: z.boolean() }))
    .errors(TEMPLATE_ERRORS)
    .handler(async ({ context, input, errors }) => {
      let files: templates.TemplateFile[];
      let template: templates.BotTemplate;
      try {
        const read = await readLink(input.link);
        if (templateDigest(selectedTemplateFiles(read.files)) !== input.digest)
          throw errors.TEMPLATE_CHANGED();
        files = selectedTemplateFiles(read.files, input);
        template = templates.readTemplate(files);
      } catch (error) {
        return refusal(error, errors);
      }
      // Hermes reads the whole SOUL into every turn; a Bot's own is held to the editor's limit.
      if (input.instructions && (template.instructions?.length ?? 0) > BOT_SOUL_MAX) {
        throw errors.TEMPLATE_TOO_BIG();
      }
      const starters = input.instructions ? wholeStarters(template.starters) : [];
      const saved = await makeBot(context, {
        home: input.home,
        profileName: input.profileName,
        name: input.name,
        hue: input.hue,
        role: input.role,
        soul: input.instructions ? (template.instructions ?? "") : "",
        ...(input.instructions ? { answerStyle: answerStyleOf(template.answerStyle) } : {}),
        ...(starters.length > 0 ? { starters } : {}),
        template: null,
      });
      if (!template.skills.length && !template.routines.length)
        return { ...saved, partsInstalled: true };
      const partsInstalled = await runTemplateAction(context, saved.bot.id, {
        op: "install",
        files,
      }).then(
        (reply) => reply.op === "install" && reply.installed,
        () => false,
      );
      return { ...saved, partsInstalled };
    }),
};
