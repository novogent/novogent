import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { NoSuchBot } from "@novogent/hermes";
import { call, ORPCError, type AnyProcedure } from "@orpc/server";

import { classifyForTest } from "./access/registry";
import type { Context } from "./context";
import { protectedProcedure, publicProcedure } from "./index";

// Every procedure is built on these bases, so a probe procedure on them meets the same chain a
// router's procedure does: a call naming a deleted Bot answers NOT_FOUND, any other failure is kept.

/** A probe is in no router, so the policy table does not name it. */
function open<T extends AnyProcedure>(probe: T): T {
  classifyForTest(probe, { rule: "public" });
  return probe;
}

function context(): Context {
  return {
    session: null,
    db: createTestDatabase().db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("unused")),
  };
}

test("a call for a Bot whose Hermes profile is gone answers NOT_FOUND", async () => {
  const probe = open(
    publicProcedure.handler(() => {
      throw new NoSuchBot("Hermes has no profile gone-bot");
    }),
  );
  await assert.rejects(
    call(probe, undefined, { context: context() }),
    (error: unknown) =>
      error instanceof ORPCError && error.code === "NOT_FOUND" && error.message === "No such Bot.",
  );
});

test("any other failure, and a refusal before the handler, keeps its own error", async () => {
  const broken = new Error("Hermes is down");
  const probe = open(
    publicProcedure.handler(() => {
      throw broken;
    }),
  );
  await assert.rejects(call(probe, undefined, { context: context() }), (error) => error === broken);
  const signedOut = open(protectedProcedure.handler(() => "reached"));
  await assert.rejects(
    call(signedOut, undefined, { context: context() }),
    (error: unknown) => error instanceof ORPCError && error.code === "UNAUTHORIZED",
  );
});
