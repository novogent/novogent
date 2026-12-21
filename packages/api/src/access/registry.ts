import { isProcedure, type AnyProcedure, type AnyRouter } from "@orpc/server";

import { appRouter } from "../routers";
import { ACCESS_POLICIES, type AccessPolicy } from "./policies";

/** A registered procedure with its dotted name; `policy` is null when nobody classified it. */
export interface Registered {
  name: string;
  procedure: AnyProcedure;
  policy: AccessPolicy | null;
}

const isPolicy = (value: unknown): value is AccessPolicy =>
  typeof value === "object" && value !== null && "rule" in value && typeof value.rule === "string";

/** Every procedure of `router` beside the policy the table names at the same path. */
export function registered(router: AnyRouter, policies: unknown): Registered[] {
  const found: Registered[] = [];
  const walk = (inner: AnyRouter, at: unknown, path: string[]) => {
    if (isProcedure(inner)) {
      found.push({ name: path.join("."), procedure: inner, policy: isPolicy(at) ? at : null });
      return;
    }
    for (const [key, next] of Object.entries(inner)) {
      const below = typeof at === "object" && at !== null ? Reflect.get(at, key) : undefined;
      walk(next as AnyRouter, below, [...path, key]);
    }
  };
  walk(router, policies, []);
  return found;
}

// A served procedure is a copy of the registered one that keeps its handler, so the handler is what
// tells which procedure runs, whatever path or client the call came by.
const byHandler = new Map<unknown, AccessPolicy>();
for (const { procedure, policy } of registered(appRouter, ACCESS_POLICIES))
  if (policy) byHandler.set(procedure["~orpc"].handler, policy);

/** The policy of the procedure a call runs; undefined for one the table does not name. */
export const policyOf = (procedure: AnyProcedure): AccessPolicy | undefined =>
  byHandler.get(procedure["~orpc"].handler);

/** Classifies a procedure a test makes for itself, which no router registers. */
export function classifyForTest(procedure: AnyProcedure, policy: AccessPolicy): void {
  byHandler.set(procedure["~orpc"].handler, policy);
}
