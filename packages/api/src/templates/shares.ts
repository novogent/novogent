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
import type { TemplateLanguage } from "../schemas/template-format";
import type { TemplateChoiceInput, TemplateShare } from "../schemas/templates";
import { TEMPLATE_TOKEN } from "./link";

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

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

/**
 * Shares the chosen parts of a Bot as a template: they are copied now, so the link keeps what was
 * shared even as the Bot changes.
 */
export async function shareTemplate(
  source: CompanySource & Pick<Context, "templatesDir">,
  sharedBy: string,
  input: TemplateChoiceInput & { botId: string; language: TemplateLanguage },
): Promise<{ share: TemplateShare; token: string }> {
  const { botId, language, ...choice } = input;
  const reply = await runTemplateAction(source, botId, { op: "snapshot", choice });
  if (reply.op !== "snapshot") throw new BindingError("mismatch");
  if ("problem" in reply.value)
    throw new templates.TemplateError(reply.value.problem, "The template could not be shared.");
  // The other Novogent has no way to know which ready-made Bot this one came from.
  const { bot } = await locateProfile(source, botId);
  const starters = startersOf(source, bot, language);
  const files = selectedTemplateFiles(reply.value.files, choice, starters);
  const sources = templates.readTemplate(files);
  const routineNames = new Map(sources.routines.map((routine) => [routine.id, routine.name]));
  const { id, token } = await storeShare(source.db, {
    botId,
    files,
    parts: {
      instructions: sources.instructions !== null,
      skills: [...input.skills],
      routines: input.routines.map((routine) => routineNames.get(routine) ?? routine),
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

/** The files an open share holds, by its link's token; null for an unknown or stopped one. */
export async function sharedFiles(
  db: Database,
  token: string,
): Promise<StoredTemplateFile[] | null> {
  if (!TEMPLATE_TOKEN.test(token)) return null;
  const [row] = await db
    .select({ files: templateShare.files })
    .from(templateShare)
    .where(and(eq(templateShare.tokenHash, hashOf(token)), isNull(templateShare.stoppedAt)));
  return row?.files ?? null;
}
