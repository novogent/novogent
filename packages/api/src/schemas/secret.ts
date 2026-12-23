import type { z } from "zod";

// A secret is a value only a person gives: an API key, a token, a password. Its field is marked
// once, here, and the mark travels with the schema into its JSON Schema, where the Bots' catalog
// reads it: a Bot's input never fills a marked field, and a person types it on their own device,
// in the app's own form or on the card a Bot's `request_secret` opens. A key a Bot made itself with
// code (`ownKey`) goes to the server from a file, so no conversation holds it either.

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

/** The metadata key that says a Bot may hand over a value it made itself, out of the conversation. */
export const OWN_KEY_MARK = "ownKey";

/**
 * Marks a secret a Bot may also make itself (an API key it created in a service, the password of an
 * account it opened). It never writes one in an action's input: its code puts the value in a file and
 * `run_novogent_action` names that file. Leave the mark off a value that says who somebody is, that
 * opens what only a person may open, or that goes to an address the same input names.
 */
export function ownKey<T extends z.ZodType>(schema: T): T {
  return schema.meta({ ...schema.meta(), [OWN_KEY_MARK]: true });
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
