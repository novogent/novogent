import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

// A companion can be offline when access is revoked. Bind the desired mode to the
// company Bot ID, so a replacement profile never inherits a former reader's access.
export const skillReader = sqliteTable(
  "skill_reader",
  {
    botId: text("bot_id").notNull(),
    skill: text("skill").notNull(),
    use: text("use", { enum: ["off", "needed", "always"] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.botId, t.skill] })],
);
