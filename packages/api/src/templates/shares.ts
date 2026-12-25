import { createHash, randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import {
  templateShare,
  type StoredTemplateFile,
  type StoredTemplateParts,
} from "@novogent/db/schema/templates";
import { templates } from "@novogent/hermes";
import { and, desc, eq, isNull } from "drizzle-orm";

import { runTemplateAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import type { CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { startersOf } from "../company/starters";
import { selectedTemplateFiles } from "../company/template-actions";
import type { Context } from "../context";
import {
  privateCountSchema,
  type PrivateCount,
  type PrivateFind,
  type ReviewTemplateInput,
  type ShareTemplateInput,
  type TemplateLinkPayload,
  type TemplateShare,
} from "../schemas/templates";
import { knownNames } from "./known-names";
import { TEMPLATE_TOKEN } from "./link";
import { findPrivate, withoutPrivate } from "./private-details";

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

/** The stored counts of what was replaced; a kind this version does not know is left out. */
const countsOf = ({ replaced = [] }: StoredTemplateParts): PrivateCount[] =>
  replaced.flatMap((each) => {
    const count = privateCountSchema.safeParse(each);
    return count.success ? [count.data] : [];
  });

/** The Bot's open shares, newest first, or the one `id` names. */
export async function listShares(
  db: Database,
  botId: string,
  id?: string,
): Promise<TemplateShare[]> {
  const rows = await db
    .select({
      id: templateShare.id,
      botId: templateShare.botId,
      parts: templateShare.parts,
      sharedBy: user.name,
      createdAt: templateShare.createdAt,
    })
    .from(templateShare)
    .leftJoin(user, eq(user.id, templateShare.sharedBy))
    .where(
      and(
        eq(templateShare.botId, botId),
        isNull(templateShare.stoppedAt),
        id === undefined ? undefined : eq(templateShare.id, id),
      ),
    )
    .orderBy(desc(templateShare.createdAt));
  return rows.map((row) => ({
    id: row.id,
    botId: row.botId,
    instructions: row.parts.instructions,
    skills: row.parts.skills,
    routines: row.parts.routines,
    sharedBy: row.sharedBy,
    createdAt: row.createdAt.getTime(),
    replaced: countsOf(row.parts),
  }));
}

/** Keeps a template's files under a new link; the token is returned once and only its hash kept. */
export async function storeShare(
  db: Database,
  share: {
    botId: string;
    files: StoredTemplateFile[];
    parts: StoredTemplateParts;
    sharedBy: string;
  },
): Promise<{ id: string; token: string }> {
  const token = randomBytes(32).toString("base64url");
  const id = randomBytes(9).toString("base64url");
  const files = selectedTemplateFiles(share.files);
  await db.insert(templateShare).values({ id, tokenHash: hashOf(token), ...share, files });
  return { id, token };
}

/** A private detail nobody decided about, or a key somebody wants to keep. */
export class DetailsUndecided extends Error {
  override name = "DetailsUndecided";
}

/** The chosen parts of a Bot as they are now, private details and all. */
async function draftOf(
  source: CompanySource & Pick<Context, "templatesDir">,
  { botId, language, instructions, skills, routines }: ReviewTemplateInput,
): Promise<templates.TemplateFile[]> {
  const choice = { instructions, skills, routines };
  const reply = await runTemplateAction(source, botId, { op: "snapshot", choice });
  if (reply.op !== "snapshot") throw new BindingError("mismatch");
  if ("problem" in reply.value)
    throw new templates.TemplateError(reply.value.problem, "The template could not be shared.");
  // The other Novogent has no way to know which ready-made Bot this one came from.
  const { bot } = await locateProfile(source, botId);
  const starters = startersOf(source, bot, language);
  return selectedTemplateFiles(reply.value.files, choice, starters, { draft: true });
}

/** The private details the chosen parts say, for their owner to replace or keep. */
export async function reviewTemplate(
  source: CompanySource & Pick<Context, "templatesDir">,
  input: ReviewTemplateInput,
): Promise<PrivateFind[]> {
  const [draft, known] = await Promise.all([draftOf(source, input), knownNames(source.db)]);
  return findPrivate(draft, known);
}

/**
 * Shares the chosen parts of a Bot as a template: they are copied now, so the link keeps what was
 * shared even as the Bot changes. The copy is searched again here, so a detail nobody chose about
 * never leaves; the Bot's own texts stay as they are.
 */
export async function shareTemplate(
  source: CompanySource & Pick<Context, "templatesDir">,
  sharedBy: string,
  input: ShareTemplateInput,
): Promise<{ share: TemplateShare; token: string }> {
  const { botId } = input;
  const [draft, known] = await Promise.all([draftOf(source, input), knownNames(source.db)]);
  const copy = withoutPrivate(draft, known, input.details);
  if (!copy) throw new DetailsUndecided();
  const files = selectedTemplateFiles(copy.files);
  const sources = templates.readTemplate(files);
  const routineNames = new Map(sources.routines.map((routine) => [routine.id, routine.name]));
  const { id, token } = await storeShare(source.db, {
    botId,
    files,
    parts: {
      instructions: sources.instructions !== null,
      skills: [...input.skills],
      routines: input.routines.map((routine) => routineNames.get(routine) ?? routine),
      ...(copy.replaced.length > 0 ? { replaced: copy.replaced } : {}),
    },
    sharedBy,
  });
  const [share] = await listShares(source.db, botId, id);
  if (!share) throw new Error("The new share was not stored");
  return { share, token };
}

/** Closes the link; whether a share was still open. */
export async function stopShare(db: Database, id: string): Promise<boolean> {
  const stopped = await db
    .update(templateShare)
    .set({ stoppedAt: new Date() })
    .where(and(eq(templateShare.id, id), isNull(templateShare.stoppedAt)))
    .returning({ id: templateShare.id });
  return stopped.length > 0;
}

/** What an open share answers with, by its link's token; null for an unknown or stopped one. */
export async function sharedTemplate(
  db: Database,
  token: string,
): Promise<TemplateLinkPayload | null> {
  if (!TEMPLATE_TOKEN.test(token)) return null;
  const [row] = await db
    .select({ files: templateShare.files, parts: templateShare.parts })
    .from(templateShare)
    .where(and(eq(templateShare.tokenHash, hashOf(token)), isNull(templateShare.stoppedAt)));
  return row
    ? { kind: "novogent-template", version: 1, files: row.files, replaced: countsOf(row.parts) }
    : null;
}
