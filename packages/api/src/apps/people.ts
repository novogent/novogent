import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { inArray } from "drizzle-orm";

/** The names of the people behind `ids`, by id; an empty id and an account that is gone have none. */
export async function peopleNamed(
  db: Pick<Database, "select">,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const known = [...new Set(ids)].filter(Boolean);
  if (known.length === 0) return new Map();
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, known));
  return new Map(rows.map((row) => [row.id, row.name]));
}
