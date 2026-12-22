import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { eq } from "drizzle-orm";

// Whose clock a time is on. A person's times are on theirs, and what the company counts by the day
// (weeks, budget months, backups) is on the server's, which is also how Hermes dates its costs.

/** The zone of the server's clock. */
export const serverZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Whether this server can tell the time in `zone`. */
export function isServerZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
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
  return [row?.chosen, row?.device].find((zone) => zone && isServerZone(zone)) ?? null;
}
