import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { neverRule } from "@novogent/db/schema/never-rules";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import {
  neverRuleValuesSchema,
  type NeverRule,
  type NeverRuleValues,
} from "../schemas/never-rules";
import { APP_TOOLS, toolNameOf, toolPrefixOf } from "../waiting/causes";

// What hermes-plugin/never.py reads: the company's rules on what Bots never do, with the names
// Hermes gives the tools of each connection.

/** The audit subject; each rule is a record of its own, added once and taken away once. */
export const NEVER_RULE = "neverRule";

const kept = z
  .object({ createdAt: z.number(), createdBy: z.string().nullable() })
  .and(neverRuleValuesSchema)
  .nullable()
  .catch(null);
/** A rule as an entry records it; null where there was none. */
export const neverValues = (value: unknown) => kept.parse(value ?? null);

type Reader = Pick<Database, "select">;

/** The company's rules, oldest first. */
export async function readNeverRules(db: Reader): Promise<NeverRule[]> {
  const rows = await db
    .select({ rule: neverRule, by: user.name })
    .from(neverRule)
    .leftJoin(user, eq(user.id, neverRule.createdBy))
    .orderBy(asc(neverRule.createdAt), asc(neverRule.id));
  return rows.map(({ rule, by }) => ({
    ...rule,
    createdAt: rule.createdAt.getTime(),
    createdBy: by ?? null,
  }));
}

const list = (addresses: readonly string[]) =>
  addresses.map((each) => (each.startsWith("@") ? `anyone at ${each.slice(1)}` : each)).join(", ");

/** The rule in the words a stopped Bot reads and passes on. */
export function neverSentence(rule: NeverRuleValues): string {
  const act =
    rule.what === "remove"
      ? "never delete anything"
      : rule.what === "tool"
        ? `never use ${rule.tool}`
        : "never send a message";
  const where = rule.connection ? ` with ${rule.connection}` : "";
  const to =
    rule.to === "anyone"
      ? ""
      : rule.to === "these"
        ? ` to ${list(rule.addresses)}`
        : ` to anybody except ${list(rule.addresses)}, and never without naming the address`;
  return `${act}${where}${to}`;
}

/** An everyday app's tools are named by the app, some with its name once more. */
const appPrefix = (app: string) => `${APP_TOOLS}${app}__`;

export function neverFile(rules: readonly NeverRule[]): string {
  return `${JSON.stringify({
    rules: rules.map((rule) => {
      const { id, bots, what, connection, tool, to, addresses } = rule;
      return {
        id,
        bots,
        what,
        prefixes: connection
          ? [toolPrefixOf(connection), appPrefix(connection)].map((name) => name.toLowerCase())
          : null,
        tools:
          connection && tool
            ? [
                toolNameOf(connection, tool),
                `${appPrefix(connection)}${tool}`,
                `${appPrefix(connection)}${connection}_${tool}`,
              ].map((name) => name.toLowerCase())
            : null,
        to,
        addresses,
        say: neverSentence(rule),
      };
    }),
  })}\n`;
}
