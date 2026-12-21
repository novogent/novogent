import { eventIterator, ORPCError } from "@orpc/server";
import { z } from "zod";

import { followMaking } from "../bot-making";
import { viewStyles } from "../company/page-styles";
import { viewDesk } from "../company/views";
import type { Context } from "../context";
import { protectedProcedure, signedInProcedure, superadminProcedure } from "../index";
import { botMakeEventSchema } from "../schemas/bots";
import {
  addBotInputSchema,
  drawnReadyViewSchema,
  planPartSchema,
  planViewSchema,
  readyViewSchema,
  roleViewSchema,
  templateCatalogSchema,
} from "../schemas/plans";
import { templateLanguageSchema, templateSlugSchema } from "../schemas/template-format";
import { templateTextSchema } from "../schemas/templates";
import { viewNameSchema } from "../schemas/views";
import { addBot } from "../templates/add-bot";
import { templateCatalog } from "../templates/catalog";
import { planOfRole } from "../templates/plan";
import {
  companySummary,
  planTexts,
  planView,
  readyView,
  roleSummary,
  roleView,
} from "../templates/view";
import { MAKE_STEPS } from "../company/provision";

// The templates this Novogent comes with (templates/README.md). Hermes has profile distributions,
// which carry no company, goals, views or tasks, so these are Novogent's own (rung 4).

const named = z.object({ id: templateSlugSchema, language: templateLanguageSchema });
const spoken = named.pick({ language: true });
const namedView = spoken.extend({ id: viewNameSchema });

const catalogOf = ({ templatesDir }: Pick<Context, "templatesDir">) =>
  templateCatalog(templatesDir);

function found<T>(template: T | null): T {
  if (!template) throw new ORPCError("NOT_FOUND", { message: "No such template." });
  return template;
}

export const readyMadeRouter = {
  /** Every ready-made Bot and company, in one language. */
  catalog: protectedProcedure
    .input(spoken)
    .output(templateCatalogSchema)
    .handler(({ context, input: { language } }) => {
      const catalog = catalogOf(context);
      return {
        roles: catalog
          .roles(language)
          .filter((role) => role.manifest.offered)
          .map(roleSummary),
        companies: catalog.companies(language).map(companySummary),
      };
    }),

  /** A ready-made Bot with everything that comes with it, and what to know before choosing it. */
  role: protectedProcedure
    .input(named)
    .output(roleViewSchema)
    .handler(({ context, input: { id, language } }) => {
      const catalog = catalogOf(context);
      return roleView(catalog, found(catalog.role(id, language)), language);
    }),

  /** A company template: its team, goals, rules, routines and what they cost. */
  company: protectedProcedure
    .input(named)
    .output(planViewSchema)
    .handler(({ context, input: { id, language } }) =>
      planView(found(catalogOf(context).company(id, language)).plan),
    ),

  /** The long texts of one part of a template: a Bot's instructions, a skill's files, its guide. */
  text: protectedProcedure
    .input(named.extend({ kind: z.enum(["role", "company"]), part: planPartSchema }))
    .output(z.array(templateTextSchema))
    .handler(({ context, input: { kind, id, language, part } }) => {
      const catalog = catalogOf(context);
      if (kind === "role") {
        const role = found(catalog.role(id, language));
        const { names, guide } = { ...role.manifest, guide: role.guide };
        const plan = planOfRole(catalog, role, { id, name: names[0] ?? id }, language);
        return found(planTexts(plan, part, [{ path: "guide.md", content: guide }]));
      }
      const { plan, guide, examples } = found(catalog.company(id, language));
      return found(planTexts(plan, part, [{ path: "guide.md", content: guide }, ...examples]));
    }),

  /**
   * Makes a Bot from a ready-made one, step by step, with its know-how, routines, views, records
   * and first task. It is made to the end when the person leaves.
   */
  addBot: superadminProcedure
    .input(addBotInputSchema)
    .output(eventIterator(botMakeEventSchema))
    .handler(async function* ({ context, input, signal }) {
      const catalog = catalogOf(context);
      const role = found(catalog.role(input.template, input.language));
      if (!role.manifest.offered)
        throw new ORPCError("NOT_FOUND", { message: "No such template." });
      yield* followMaking(
        [...MAKE_STEPS, "parts"],
        (at) => addBot(context, catalog, role, input, at),
        signal,
      );
    }),

  /** The ready views, and whether the company has each. */
  views: protectedProcedure
    .input(spoken)
    .output(z.array(readyViewSchema))
    .handler(async ({ context, input: { language } }) => {
      const here = new Set((await viewDesk(context.db).list()).map((view) => view.name));
      return catalogOf(context)
        .views(language)
        .map((view) => readyView(view, here.has(view.manifest.id)));
    }),

  /** A ready view with its sample as a screen draws it; like `views.drawn`, no Bot calls it. */
  drawnView: signedInProcedure
    .input(namedView)
    .output(drawnReadyViewSchema)
    .handler(async ({ context, input: { id, language } }) => {
      const { manifest, page: template } = found(catalogOf(context).view(id, language));
      const drawn = { template, schema: manifest.schema, sample: manifest.sample };
      return { ...drawn, css: await viewStyles(drawn) };
    }),

  /** Adds a ready view, so every Bot can draw with it; one of that name stays as it is. */
  addView: protectedProcedure
    .input(namedView)
    .output(z.object({ added: z.boolean() }))
    .handler(async ({ context, input: { id, language } }) => {
      const { manifest, page } = found(catalogOf(context).view(id, language));
      const desk = viewDesk(context.db);
      if ((await desk.list()).some((view) => view.name === id)) return { added: false };
      const { title, use, schema, sample } = manifest;
      await desk.save(context.actor, { name: id, title, use, schema, sample, template: page });
      return { added: true };
    }),
};
