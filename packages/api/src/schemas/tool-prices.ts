import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { connectionNameSchema, connectionToolNameSchema } from "./connections.ts";

// What an owner says one use of a connection's tools costs (ADR-024). Hermes knows no such price.

/** The most one use or one credit may cost, in the unit it is priced in. */
export const TOOL_PRICE_MAX = 10_000;
const amount = z.number().positive().max(TOOL_PRICE_MAX);

const values = z.object({
  /** Whether the prices are US dollars or the service's own credits. */
  unit: z.enum(["usd", "credit"]),
  /** What one credit costs in US dollars. */
  creditUsd: amount.nullable(),
  /** The price of one finished call, by the tool's name at the service. */
  prices: z
    .record(connectionToolNameSchema, amount)
    .refine((prices) => Object.keys(prices).length <= 500),
  /** Hermes asks before a chat, and refuses in a routine, past this much, in the same unit. */
  chatLimit: amount.nullable(),
});
export const toolPriceValuesSchema = values.refine(
  ({ unit, creditUsd }) => unit === "usd" || creditUsd !== null,
  { path: ["creditUsd"], message: "Say what one credit costs in US dollars" },
);
export type ToolPriceValues = z.infer<typeof toolPriceValuesSchema>;

export const toolPricesSchema = z.object({
  /** Null while no tool of the connection has a price. */
  values: values.nullable(),
  /** What its priced calls cost this month, in US dollars. */
  spent: z.number().nonnegative(),
});
export type ToolPrices = z.infer<typeof toolPricesSchema>;

export const setToolPricesSchema = z.object({
  botId: botIdSchema,
  connection: connectionNameSchema,
  /** Null takes every price of the connection away. */
  values: toolPriceValuesSchema.nullable(),
});
export type SetToolPricesInput = z.input<typeof setToolPricesSchema>;
