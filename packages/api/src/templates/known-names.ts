import type { Database } from "@novogent/db";
import { appRecord } from "@novogent/db/schema/apps";
import { user } from "@novogent/db/schema/auth";
import { and, desc, eq } from "drizzle-orm";

import type { KnownNames } from "./private-details";

/** What an app calls the collection its customers are kept in, in English and Turkish. */
const CUSTOMERS = /customer|client|contact|lead|account|müşteri|musteri|cari|kişi/iu;
/** The fields of such a record that hold the customer's name. */
const NAME_FIELD =
  /^(?:(?:full|company|customer|client)[_ -]?name|name|company|title|ad|adı|unvan|firma)$/iu;
/** The most customers looked for, newest first. */
const CUSTOMERS_MAX = 2000;

/**
 * The people and customers this workspace knows by name: its accounts, and the records its own
 * apps keep of customers for everybody.
 */
export async function knownNames(db: Database): Promise<KnownNames> {
  const [people, collections] = await Promise.all([
    db.select({ name: user.name }).from(user),
    db
      .selectDistinct({ collection: appRecord.collection })
      .from(appRecord)
      .where(eq(appRecord.access, "shared")),
  ]);
  const customers = new Set<string>();
  for (const { collection } of collections) {
    if (!CUSTOMERS.test(collection)) continue;
    const rows = await db
      .select({ data: appRecord.data })
      .from(appRecord)
      .where(and(eq(appRecord.collection, collection), eq(appRecord.access, "shared")))
      .orderBy(desc(appRecord.at))
      .limit(CUSTOMERS_MAX);
    for (const { data } of rows) {
      if (typeof data !== "object" || data === null) continue;
      for (const [field, value] of Object.entries(data))
        if (typeof value === "string" && NAME_FIELD.test(field)) customers.add(value.trim());
    }
  }
  return {
    people: people.map(({ name }) => name),
    customers: [...customers].slice(0, CUSTOMERS_MAX),
  };
}
