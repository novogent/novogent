import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * What an owner says one use of a connection's tools costs (ADR-024). Hermes has no price for them,
 * so each figure is an estimate. `chat_limit` is Hermes's own stop inside one chat, off when null.
 */
export const toolPrice = sqliteTable(
  "tool_price",
  {
    botId: text("bot_id").notNull(),
    connection: text("connection").notNull(),
    /** Whether `prices` are US dollars or the service's credits, which `credit_usd` prices. */
    unit: text("unit", { enum: ["usd", "credit"] }).notNull(),
    creditUsd: real("credit_usd"),
    /** The price of one finished call, by the tool's name at the service. */
    prices: text("prices", { mode: "json" }).$type<Record<string, number>>().notNull(),
    chatLimit: real("chat_limit"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
    updatedBy: text("updated_by"),
  },
  (table) => [primaryKey({ columns: [table.botId, table.connection] })],
);

/**
 * What a Bot's finished calls of priced tools cost, in US dollars at the price of their moment, by
 * the server's local day and the session that made them, as `work_usage` keeps model use.
 */
export const toolCharge = sqliteTable(
  "tool_charge",
  {
    botId: text("bot_id").notNull(),
    session: text("session").notNull(),
    day: text("day").notNull(),
    connection: text("connection").notNull(),
    tool: text("tool").notNull(),
    calls: integer("calls").notNull(),
    cost: real("cost").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.botId, table.session, table.day, table.connection, table.tool],
    }),
    index("tool_charge_day_idx").on(table.day),
  ],
);

/** What an owner pays each month for a plan, shown beside the spend and counted in no budget. */
export const planPrice = sqliteTable("plan_price", {
  /** The service as Hermes names it. */
  service: text("service").primaryKey(),
  name: text("name").notNull(),
  /** In hundredths of `currency`, a three-letter code. */
  amount: integer("amount").notNull(),
  currency: text("currency").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
  updatedBy: text("updated_by"),
});
