import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import type { DatabaseConfig } from "./config";
import { relations } from "./relations";
import { OTHER_PROCESS_MS, takeTurns } from "./turns";

export function createDb(env: DatabaseConfig) {
  const client = takeTurns(createClient({ url: env.DATABASE_URL, timeout: OTHER_PROCESS_MS }));

  return drizzle({ client, relations });
}

type Connected = ReturnType<typeof createDb>;

/** An interface, because an emitted type that holds a database names it instead of writing out every table. */
export interface Database extends Connected {}
