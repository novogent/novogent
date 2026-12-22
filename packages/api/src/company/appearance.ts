import { randomInt } from "node:crypto";

import type { Database } from "@novogent/db";
import { companyAppearance } from "@novogent/db/schema/company";
import { BOT_HUES, DEFAULT_BOT_HUE } from "@novogent/tokens";
import { eq } from "drizzle-orm";

import type { Appearance, CompanyLook } from "../schemas/company";

/** The id of the appearance's one row. */
const APPEARANCE_ID = "company";

const stored = async (db: Database) =>
  (
    await db
      .select({
        name: companyAppearance.name,
        hue: companyAppearance.hue,
        colour: companyAppearance.colour,
        logo: companyAppearance.logo,
      })
      .from(companyAppearance)
      .where(eq(companyAppearance.id, APPEARANCE_ID))
      .limit(1)
  )[0];

/**
 * How the company looks. A company that never had a colour gets a palette hue at random, kept from
 * then on, so two companies a person works for most likely differ before anyone picks one.
 */
export async function readAppearance(db: Database, initialName?: string): Promise<CompanyLook> {
  const row = await stored(db);
  if (row) return row;
  const hue = BOT_HUES[randomInt(BOT_HUES.length)] ?? DEFAULT_BOT_HUE;
  // Two first reads at once keep whichever hue was written first.
  await db
    .insert(companyAppearance)
    .values({ id: APPEARANCE_ID, hue, name: initialName })
    .onConflictDoNothing();
  return (await stored(db)) ?? { name: null, hue, colour: null, logo: null };
}

/** The owner's name for the company, or null for none; the colour and the logo stay. */
export async function writeName(
  db: Database,
  userId: string,
  name: string | null,
): Promise<CompanyLook> {
  await readAppearance(db);
  await db
    .update(companyAppearance)
    .set({ name, updatedBy: userId, updatedAt: new Date() })
    .where(eq(companyAppearance.id, APPEARANCE_ID));
  return readAppearance(db);
}

/** The owner's choice of the company's time zone. */
export async function writeTimeZone(db: Database, userId: string, timeZone: string): Promise<void> {
  await readAppearance(db);
  await db
    .update(companyAppearance)
    .set({ timeZone, updatedBy: userId, updatedAt: new Date() })
    .where(eq(companyAppearance.id, APPEARANCE_ID));
}

/** The owner's choice of the company's colour; the logo stays. */
export async function writeAppearance(
  db: Database,
  userId: string,
  appearance: Appearance,
): Promise<CompanyLook> {
  await db
    .insert(companyAppearance)
    .values({ id: APPEARANCE_ID, ...appearance, updatedBy: userId })
    .onConflictDoUpdate({
      target: companyAppearance.id,
      set: { ...appearance, updatedBy: userId, updatedAt: new Date() },
    });
  return readAppearance(db);
}

/** The owner's logo for the company, or null for none; the colour stays. */
export async function writeLogo(
  db: Database,
  userId: string,
  logo: string | null,
): Promise<CompanyLook> {
  // The row exists once read, with the hue a company that never chose one keeps.
  await readAppearance(db);
  await db
    .update(companyAppearance)
    .set({ logo, updatedBy: userId, updatedAt: new Date() })
    .where(eq(companyAppearance.id, APPEARANCE_ID));
  return readAppearance(db);
}
