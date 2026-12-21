import type { Database } from "@novogent/db";
import { skillReader } from "@novogent/db/schema/knowledge";
import type { skillCache } from "@novogent/hermes";
import { and, eq, inArray } from "drizzle-orm";
import type { SkillUse } from "../schemas/abilities";
import type { BoundProfile } from "./bindings";
import { knowledge } from "./knowledge";

export async function savedUse(db: Database, botId: string, name: string) {
  const [choice] = await db
    .select()
    .from(skillReader)
    .where(and(eq(skillReader.botId, botId), eq(skillReader.skill, name)));
  return choice?.use;
}

export async function chooseUse(db: Database, botId: string, name: string, use: SkillUse) {
  await db
    .insert(skillReader)
    .values({ botId, skill: name, use })
    .onConflictDoUpdate({ target: [skillReader.botId, skillReader.skill], set: { use } });
}

/** Capture defaults once. Changing the default later must never grant a previous non-reader. */
export async function choicesFor(
  db: Database,
  bots: BoundProfile[],
  bundles: skillCache.SkillBundle[],
) {
  const members = [];
  for (const { botId, profile, proof } of bots) {
    const uses: Record<string, SkillUse> = {};
    if (bundles.length) {
      const rows = await db
        .select()
        .from(skillReader)
        .where(
          and(
            eq(skillReader.botId, botId),
            inArray(
              skillReader.skill,
              bundles.map((item) => item.name),
            ),
          ),
        );
      const saved = new Map(rows.map((row) => [row.skill, row.use]));
      for (const { name, newBots } of bundles) {
        const use = saved.get(name);
        if (use) {
          uses[name] = use;
          continue;
        }
        const initial = newBots ? "needed" : "off";
        await db
          .insert(skillReader)
          .values({ botId, skill: name, use: initial })
          .onConflictDoNothing();
        uses[name] = (await savedUse(db, botId, name)) ?? "off";
      }
    }
    members.push({ name: profile.name, proof, uses });
  }
  return knowledge.parse({ members, bundles });
}
