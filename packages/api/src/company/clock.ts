import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { companyAppearance } from "@novogent/db/schema/company";
import { eq } from "drizzle-orm";

import { isZone } from "../schemas/time-zone";

// Whose clock a time is on. A person's times are on theirs. The company's weeks, reviews and new
// routines are on the company's. Budget months and backups stay on the server's, because Hermes
// dates its costs by that day.

/** The zone of the server's clock. */
export const serverZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** The company's zone: the one its owner chose, else the server's. */
export async function companyZone(db: Pick<Database, "select">): Promise<string> {
  const [row] = await db
    .select({ zone: companyAppearance.timeZone })
    .from(companyAppearance)
    .limit(1);
  return isZone(row?.zone) ? row.zone : serverZone();
}

/** The zone a person reads times in: the one they chose, else their device's; null while unknown. */
export async function personZone(
  db: Pick<Database, "select">,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ chosen: userAppearance.timeZone, device: userAppearance.deviceTimeZone })
    .from(userAppearance)
    .where(eq(userAppearance.userId, userId));
  return [row?.chosen, row?.device].find(isZone) ?? null;
}
