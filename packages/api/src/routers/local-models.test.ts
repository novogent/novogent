import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, type HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";
import { enrollmentFixture } from "../company/enrollment.fixtures";

// Hermes's refusals of a download or a switch as the client's errors: a managed Hermes (a package
// manager installed it) refuses the switch's config write with its own 409, which is not a model
// too big for this computer.

let store: TestDatabase;

beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function engine(hub: HermesHub) {
  const changes: string[] = [];
  let unavailable = false;
  let active = false;
  const job = {
    job_id: "matching-job",
    kind: "model-download",
    model_id: "small",
    status: "running",
  };
  Object.assign(hub.api, {
    async request(
      method: string,
      path: string,
      request: { body?: unknown; schema: { parse: (value: unknown) => unknown } },
    ) {
      const action = path.slice("/api/local-models/".length);
      if (unavailable) throw new HermesApiError("missing", 404);
      if (method === "POST") {
        changes.push(action);
        if (action === "download") {
          active = true;
          return request.schema.parse({ job_id: job.job_id });
        }
        assert.deepEqual(request.body, { job_id: job.job_id });
        return request.schema.parse({});
      }
      switch (action) {
        case "status":
          return request.schema.parse({ runtime_installed: true, models: [] });
        case "catalog":
          return request.schema.parse({ models: [] });
        case "hardware":
          return request.schema.parse({});
        case "jobs":
          return request.schema.parse({ jobs: active ? [job] : [] });
        default:
          throw new Error("unexpected local model request");
      }
    },
  });
  return {
    changes,
    finish: () => {
      job.status = "done";
    },
    disable: () => {
      unavailable = true;
    },
  };
}

test("matching local model jobs stay on the selected engine through completion", async (t) => {
  const { db, owner, installations, connect, second } = await enrollmentFixture(t);
  const left = engine(await installations.resolve());
  const right = engine(second);
  const home = await installations.attachRemote(connect());
  const as = {
    context: {
      db,
      installations,
      hermes: installations.resolve,
      session: owner,
      trustedOrigins: [],
    },
  };
  const api = appRouter.localModels;
  const download = async (target: string) => {
    const { jobId } = await call(api.download, { home: target, modelId: "small" }, as);
    assert.ok(jobId);
    return jobId;
  };
  const jobId = await download(home);
  const other = await download("primary");
  assert.notEqual(jobId, other);
  for (const action of [api.pause, api.resume, api.cancel]) {
    await assert.rejects(
      call(action, { home: "primary", jobId }, as),
      (error) => code(error) === "MODEL_UNKNOWN",
    );
  }
  await call(api.pause, { home, jobId }, as);
  await call(api.resume, { home, jobId }, as);
  const overview = (target: string) => call(api.overview, { home: target }, as);
  right.finish();
  assert.equal((await overview("primary")).jobs[0]?.status, "running");
  const done = (await overview(home)).jobs[0];
  assert.equal(done?.status, "done");
  assert.equal(done?.id, jobId);
  right.disable();
  assert.equal((await overview(home)).supported, false);
  assert.equal((await overview("primary")).supported, true);
  await call(api.cancel, { home: "primary", jobId: other }, as);
  assert.deepEqual((await overview("primary")).jobs, []);
  assert.deepEqual(right.changes, ["download", "download/pause", "download/resume"]);
  assert.deepEqual(left.changes, ["download", "download/pause"]);
});

test("a model is unloaded and deleted by its build, the engine turns off, and an unknown model is refused", async () => {
  const asked: string[] = [];
  const hub = {
    api: {
      request: async (method: string, path: string, options: { body?: unknown }) => {
        asked.push(`${method} ${path.slice("/api/local-models/".length)}`);
        if (path.endsWith("/gone-q4")) throw new HermesApiError("model not found", 404);
        // Hermes's answer when no engine runs, so nothing is in memory.
        if (path.endsWith("/eject")) throw new HermesApiError("not running", 409);
        return options.body;
      },
    },
  } as unknown as HermesHub;
  const as = {
    context: {
      session: await testPerson(store.db, "owner", { owner: true }),
      db: store.db,
      trustedOrigins: [],
      hermes: () => Promise.resolve(hub),
    } satisfies Context,
  };
  const api = appRouter.localModels;

  await call(api.unload, { home: "primary", variant: "qwen3-8b-q4" }, as);
  await call(api.remove, { home: "primary", variant: "qwen3-8b-q4" }, as);
  await call(api.setEngine, { home: "primary", on: false }, as);
  assert.deepEqual(asked, ["POST eject", "DELETE models/qwen3-8b-q4", "POST server"]);
  await assert.rejects(
    call(api.remove, { home: "primary", variant: "gone-q4" }, as),
    (error) => code(error) === "MODEL_UNKNOWN",
  );
});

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
      session: await testPerson(store.db, "owner", { owner: true }),
      db: store.db,
      trustedOrigins: [],
      hermes: () => Promise.resolve(hub),
    } satisfies Context,
  };

  await assert.rejects(
    call(appRouter.localModels.use, { home: "primary", variant: "qwen3-8b-q4" }, as),
    (error) => code(error) === "HERMES_MANAGED",
  );
  await assert.rejects(
    call(appRouter.localModels.download, { home: "primary", modelId: "qwen3-8b" }, as),
    (error) => code(error) === "MODEL_TOO_BIG",
  );
});
