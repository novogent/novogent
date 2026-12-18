import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** When the server's computer is kept from falling asleep: never, while a Bot works, or always. */
export const KEEP_AWAKE_MODES = ["off", "working", "always"] as const;
export type KeepAwakeMode = (typeof KEEP_AWAKE_MODES)[number];

/**
 * How this installation's server behaves on its computer, one row with the id `server`; a missing
 * row means the defaults. Only the owner changes it.
 */
export const serverSetting = sqliteTable("server_setting", {
  id: text("id").primaryKey(),
  keepAwake: text("keep_awake", { enum: KEEP_AWAKE_MODES }).notNull().default("working"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  updatedBy: text("updated_by"),
});
