import type { z } from "zod";

// A secret is a value only a person gives: an API key, a token, a password. Its field is marked
// once, here, and the mark travels with the schema into its JSON Schema, where the Bots' catalog
// reads it: a Bot's input never fills a marked field, and a person types it on their own device,
// in the app's own form or on the card a Bot's `request_secret` opens.

/** The metadata key the mark is kept under, and so the JSON Schema keyword a Bot reads. */
export const SECRET_MARK = "secret";

/** The mark of a record some of whose values are secrets. */
export const SOME_SECRETS = "some";

/**
 * Marks a field as a secret. Wrap the finished schema: zod keeps metadata on one schema instance,
 * so a check chained after the mark would drop it. `.optional()` and `.default()` may follow.
 */
export function secret<T extends z.ZodType>(schema: T): T {
  return schema.meta({ ...schema.meta(), [SECRET_MARK]: true });
}

/**
 * Marks a record whose secrecy is per key (a platform's settings, where the service that owns them
 * says which are passwords). Its procedure refuses a Bot's value for a secret key itself.
 */
export function secretValues<T extends z.ZodType>(schema: T): T {
  return schema.meta({ ...schema.meta(), [SECRET_MARK]: SOME_SECRETS });
}

/** What a Bot reads when its input fills secret fields, in English: how the value gets there instead. */
export function secretRefusal(fields: readonly string[]): string {
  const one = fields.length === 1;
  return (
    `${fields.join(", ")} ${one ? "is a secret" : "are secrets"} only a person types, on their own ` +
    "device, and never in chat. Call request_secret with this action, the rest of its input and " +
    `${one ? "that field" : "those fields"}: the person types ${one ? "it" : "them"} on a card and you are told how it went.`
  );
}
