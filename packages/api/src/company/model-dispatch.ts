import { installationOf } from "./identity";
import { randomUUID } from "node:crypto";

import { ORPCError } from "@orpc/server";
import type { z } from "zod";

import type { Context, Person } from "../context";
import { BindingError } from "./bindings";
import { companyHomes } from "./installations";
import { executeModel, type ModelAction } from "./model-host";
import type { modelRefusal } from "./model-command";

const issuers = new WeakMap<object, Map<string, string>>();
function principal(link: object, person: Person | null) {
  let callers = issuers.get(link);
  if (!callers) {
    callers = new Map();
    issuers.set(link, callers);
  }
  const key = person?.id ?? "";
  const opaque = callers.get(key) ?? randomUUID();
  callers.set(key, opaque);
  return opaque;
}

async function ask(
  context: Context & { person: Person | null },
  home: string,
  action: ModelAction,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (home === "primary") {
    const hub = await context.hermes();
    return executeModel(hub, action, { signal, principal: principal(hub, context.person) });
  }
  const member = (await companyHomes(context.db)).find((row) => !row.primary && row.id === home);
  if (!member?.target) throw new BindingError("unknown");
  const remote = await context.installations?.remoteBinding(member.target);
  if (remote) {
    const value = await remote.home.modelService(
      remote.bot,
      action,
      principal(remote.home, context.person),
      signal,
    );
    await remote.verify();
    return value;
  }
  const hub = await context.hermes(member.target);
  if (installationOf(hub) !== home) throw new BindingError("mismatch");
  const result = await executeModel(hub, action, {
    signal,
    principal: principal(hub, context.person),
  });
  if ((await context.hermes(member.target)) !== hub || installationOf(hub) !== home)
    throw new BindingError("changed");
  return result;
}

export async function runModelCommand<Output extends z.ZodType>(
  context: Context & { person: Person | null },
  spec: { op: ModelAction["op"]; request: z.ZodType<ModelAction>; output: Output },
  { home, ...fields }: { home: string },
  signal?: AbortSignal,
  errors?: Partial<Record<z.infer<typeof modelRefusal>, () => Error>>,
): Promise<z.output<Output>> {
  const request = spec.request.parse({ op: spec.op, input: fields });
  const reply = await ask(context, home, request, signal ?? new AbortController().signal);
  if (reply.op === "refused") throw errors?.[reply.code]?.() ?? new ORPCError("CONFLICT");
  if (reply.op !== request.op) throw new BindingError("mismatch");
  return spec.output.parse(reply.value);
}
