import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, type HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { appRouter } from "./index";

// Hermes's refusals of a download or a switch as the client's errors: a managed Hermes (a package
// manager installed it) refuses the switch's config write with its own 409, which is not a model
// too big for this computer.

let store: TestDatabase;

beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function owner(): Session {
  const now = new Date();
  return {
    session: {
      id: "session-1",
      createdAt: now,
      updatedAt: now,
      userId: "person-1",
      expiresAt: new Date(now.getTime() + 60_000),
      token: "not-a-real-session",
    },
    user: {
      id: "person-1",
      name: "Test person",
      email: "person@example.test",
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      superadmin: true,
    },
  };
}

/** A Hermes 1.0.7 API host that answers each local-models route with `answers[path]`'s refusal. */
function refusingHub(answers: Record<string, HermesApiError>): HermesHub {
  const api = {
    request: async (
      method: string,
      path: string,
      options: { schema: { parse: (value: unknown) => unknown } },
    ) => {
      if (method === "GET" && path === "/api/local-models/jobs") {
        return options.schema.parse({ jobs: [] });
      }
      const refusal = answers[path];
      if (refusal) throw refusal;
      throw new Error(`no answer for ${method} ${path}`);
    },
  };
  return { api } as unknown as HermesHub;
}

const code = (error: unknown) => (error instanceof ORPCError ? error.code : String(error));

test("a managed Hermes's refusal of a switch is its own error; a model that does not fit is still too big", async () => {
  const hub = refusingHub({
    "/api/local-models/activate": new HermesApiError("refused", 409, {
      detail:
        "Cannot activate a local model: this Hermes installation is managed by Homebrew. Use your package manager to upgrade or reinstall Hermes.",
    }),
    "/api/local-models/download": new HermesApiError("refused", 409, {
      detail: "no variant of qwen3-8b fits this machine",
    }),
  });
  const as = {
    context: {
      session: owner(),
      db: store.db,
      trustedOrigins: [],
      hermes: () => Promise.resolve(hub),
    } satisfies Context,
  };

  await assert.rejects(
    call(appRouter.localModels.use, { variant: "qwen3-8b-q4" }, as),
    (error) => code(error) === "HERMES_MANAGED",
  );
  await assert.rejects(
    call(appRouter.localModels.download, { modelId: "qwen3-8b" }, as),
    (error) => code(error) === "MODEL_TOO_BIG",
  );
});
