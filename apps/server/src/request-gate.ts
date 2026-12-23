import { ACCESS_POLICIES } from "@novogent/api/access/policies";
import { registered } from "@novogent/api/access/registry";
import { appRouter } from "@novogent/api/routers/index";
import { ORPCError, ValidationError } from "@orpc/server";
import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

// What a request must be before a procedure reads it: from one of Novogent's own pages or a program,
// and no larger than its caller and procedure allow.

const KIB = 1024;
const MIB = 1024 * KIB;

/** A caller without a session only signs in, checks an invitation or asks for the server's state. */
export const SIGNED_OUT_BODY = 64 * KIB;
/** The largest JSON call: a skill with all of its files. */
export const SIGNED_IN_BODY = 10 * MIB;
/** Past this only an owner sends a file (a Bot brought in from a file). */
const MEMBER_FILE = 32 * MIB;
/** The multipart framing and the other fields beside a file. */
const AROUND_FILE = MIB;

/** The most bytes the file in a procedure's input may have, or null for an input without one. */
function fileMaximum(schema: unknown): number | null {
  if (!(schema instanceof z.ZodType)) return null;
  const found: number[] = [];
  z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
    override: ({ zodSchema, jsonSchema }) => {
      if (zodSchema._zod.def.type !== "file") return;
      // A file without a maximum gets the default limit.
      if (typeof jsonSchema.maxLength === "number") found.push(jsonSchema.maxLength);
    },
  });
  return found.length > 0 ? Math.max(...found) : null;
}

const files = new Map<string, number>();
for (const { name, procedure } of registered(appRouter, ACCESS_POLICIES)) {
  const maximum = fileMaximum(procedure["~orpc"].inputSchema);
  if (maximum !== null) files.set(name, maximum);
}

/** The most bytes a call at `path` (after its prefix) may carry; an unknown path gets the default. */
export function bodyMaximum(
  path: string,
  caller: { superadmin?: boolean | null } | undefined,
): number {
  if (!caller) return SIGNED_OUT_BODY;
  const file = files.get(path.split("/").filter(Boolean).join(".")) ?? 0;
  if (file > MEMBER_FILE && caller.superadmin !== true) return SIGNED_IN_BODY;
  return Math.max(SIGNED_IN_BODY, file > 0 ? file + AROUND_FILE : 0);
}

/** Refuses a body past `maxSize` with 413, counting the bytes of one sent without a length. */
export const limitBody = (maxSize: number): MiddlewareHandler =>
  bodyLimit({ maxSize, onError: (c) => c.text("Payload Too Large", 413) });

/**
 * Whether a request that carries a session cookie comes from one of Novogent's own pages or from a
 * program. A browser names the page's origin on every POST, `null` for a sandboxed frame; one that
 * leaves it out still says a request is cross-site. A program sends neither.
 */
export function fromOwnPage(headers: Headers, origins: ReadonlySet<string>): boolean {
  const origin = headers.get("origin");
  if (origin !== null) return origins.has(origin);
  const site = headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "none";
}

/**
 * A request's log line without the keys its address carries: a query can hold a one-time ticket,
 * and a shared template and an app's frame are opened by a key in the path.
 */
export const loggedAddress = (line: string): string =>
  line
    .replace(/\?\S*/, "")
    .replace(/(\/api\/templates\/)[^\s/]+/, "$1*")
    .replace(/(\/app-frame\/[^\s/]+\/)[^\s/]+/, "$1*");

/**
 * A failed call as the log keeps it. A refused input is told by its field names only: the error
 * carries the whole input, secrets a person typed included.
 */
export function failureText(error: unknown): string {
  if (!(error instanceof ORPCError))
    return error instanceof Error ? (error.stack ?? error.message) : "unknown failure";
  const line = `${error.code} ${error.status}: ${error.message}`;
  const { cause } = error;
  if (cause instanceof ValidationError) {
    const fields = cause.issues.map(({ path }) =>
      (path ?? []).map((part) => String(typeof part === "object" ? part.key : part)).join("."),
    );
    return `${line} (${[...new Set(fields)].join(", ")})`;
  }
  return cause instanceof Error ? `${line}\n${cause.stack ?? cause.message}` : line;
}

/** Logs a failed call. A missing Bot, group or topic is an answer the request line already shows. */
export function logFailure(error: unknown): void {
  if (error instanceof ORPCError && error.code === "NOT_FOUND") return;
  console.error(failureText(error));
}

/** The HTTP adapter can abort with a string. Only the request's own reason identifies a disconnect. */
export function requestFailure(
  error: unknown,
  { request }: { request: { signal?: AbortSignal } },
): void {
  if (request.signal?.aborted && request.signal.reason === error)
    throw new ORPCError("CLIENT_CLOSED_REQUEST");
  logFailure(error);
}
