import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { ACCOUNT_ERROR_CODES } from "../schemas/accounts";
import { LOCAL_MODEL_ERROR_CODES } from "../schemas/local-models";
import { installationChoiceSchema } from "../schemas/enrollment";

export const modelRefusal = z.enum([...ACCOUNT_ERROR_CODES, ...LOCAL_MODEL_ERROR_CODES]);
export class ModelRefusal extends Error {
  constructor(readonly code: z.infer<typeof modelRefusal>) {
    super(code);
  }
}

export interface ModelScope {
  /** An opaque identifier for the caller on this connection, never a browser session. */
  principal: string;
  signal: AbortSignal;
}

/** Share each operation's fields and result across the public procedure and the typed peer link.
 * Only the company sees the selected home. A companion always operates on its own hub. */
export function modelCommand<
  const Key extends string,
  Fields extends z.core.$ZodShape,
  Value extends z.ZodType,
>(
  op: Key,
  fields: z.ZodObject<Fields>,
  output: Value,
  run: (
    hub: HermesHub,
    input: z.output<typeof fields>,
    scope: ModelScope,
  ) => Promise<z.output<Value>>,
) {
  const request = z.strictObject({ op: z.literal(op), input: fields.strict() });
  const reply = z.strictObject({ op: z.literal(op), value: output });
  return {
    input: fields.extend({ home: installationChoiceSchema }),
    op,
    output,
    request,
    reply,
    async execute(hub: HermesHub, raw: unknown, scope: ModelScope) {
      scope.signal.throwIfAborted();
      const value = await run(hub, fields.parse(raw), scope);
      scope.signal.throwIfAborted();
      return reply.parse({ op, value });
    },
  };
}
