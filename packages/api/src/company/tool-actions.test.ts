import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

import { HermesApiError, HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { executeTool, toolAction, toolResult } from "./tool-actions";

function home() {
  return new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
}

test("the host checks setup values against its own service fields and hides refused values", async () => {
  const hub = home();
  const value = randomBytes(12).toString("hex");
  const writes: string[] = [];
  hub.api.request = async (method, path, request) => {
    assert.equal(request.profile, "ada");
    if (method === "PUT") {
      writes.push(path);
      throw new HermesApiError("Refused", 400, `Invalid value ${value}`);
    }
    if (path === "/api/tools/toolsets")
      return request.schema.parse([
        {
          name: "browser",
          label: "Browser",
          description: "",
          enabled: false,
          configured: false,
          tools: [],
        },
      ]);
    if (path === "/api/env")
      return request.schema.parse({
        ACCESS_KEY: { is_password: true, value },
        PROJECT_ID: { is_password: false },
      });
    assert.equal(path, "/api/tools/toolsets/browser/config");
    return request.schema.parse({
      providers: [
        {
          name: "Cloud",
          is_active: true,
          status: "needs_keys",
          post_setup: "internal",
          env_vars: [
            { key: "ACCESS_KEY", is_set: true },
            { key: "PROJECT_ID", is_set: false },
          ],
        },
      ],
    });
  };
  const setup = await executeTool(hub, "ada", { op: "toolSetup", name: "browser" });
  assert.equal(setup.op, "toolSetup");
  assert.equal(setup.setup.services[0]?.fields[0]?.secret, true);
  assert.equal(JSON.stringify(toolResult.parse(setup)).includes(value), false);
  const choice = {
    op: "setUpTool",
    name: "browser",
    service: "Cloud",
    turnOn: false,
    values: { ACCESS_KEY: value },
  } as const;
  assert.equal(toolAction.safeParse(choice).success, false);
  assert.deepEqual(await executeTool(hub, "ada", { ...choice, actor: "bot" }), {
    op: "setUpTool",
    outcome: { status: "secret", keys: ["ACCESS_KEY"] },
  });
  assert.deepEqual(writes, []);
  const owner = await executeTool(hub, "ada", { ...choice, actor: "person" });
  assert.equal(JSON.stringify(owner).includes(value), false);
  assert.deepEqual(owner, {
    op: "setUpTool",
    outcome: { status: "refused", detail: "A value was refused." },
  });
  assert.deepEqual(
    await executeTool(hub, "ada", { ...choice, actor: "bot", values: { PROJECT_ID: value } }),
    {
      op: "setUpTool",
      outcome: { status: "refused", detail: "Invalid value [value]" },
    },
  );
  assert.deepEqual(writes, ["/api/tools/toolsets/browser/env", "/api/tools/toolsets/browser/env"]);
  assert.equal(toolResult.safeParse({ ...owner, values: choice.values }).success, false);
});

test("a saved secret never goes to an address it was not given for", async () => {
  const hub = home();
  const writes: unknown[] = [];
  let kept = true;
  hub.api.request = async (method, path, request) => {
    if (path.startsWith("/api/plugins/")) return request.schema.parse({ runs: {}, why: null });
    if (method !== "GET") {
      writes.push([method, path, request.body]);
      if (method === "DELETE") throw new HermesApiError("Gone already", 404);
      return request.schema.parse({ ok: true });
    }
    if (path === "/api/tools/toolsets") {
      const row = { name: "web", label: "", description: "", enabled: true, configured: true };
      return request.schema.parse([{ ...row, tools: [] }]);
    }
    if (path === "/api/env") return request.schema.parse({ HOSTED_URL: { is_password: false } });
    const service = (name: string, env_vars: unknown[]) => ({
      name,
      env_vars,
      is_active: false,
      status: "ready",
    });
    const secret = { key: "HOSTED_API_KEY", is_set: kept };
    const url = { key: "HOSTED_URL", is_set: false };
    return request.schema.parse({
      providers: [
        service("Hosted", [secret]),
        service("Own server", [url]),
        service("Both", [secret, url]),
        service("Another", [{ key: "OTHER_API_KEY", is_set: true }]),
      ],
    });
  };
  const change = (
    service: string,
    values: Record<string, string>,
    actor: "person" | "bot" = "person",
  ) =>
    executeTool(hub, "ada", {
      op: "setUpTool",
      name: "web",
      turnOn: false,
      service,
      values,
      actor,
    });
  const address = { HOSTED_URL: "https://search.example.test" };

  assert.deepEqual(await change("Own server", address, "bot"), {
    op: "setUpTool",
    outcome: { status: "secret", keys: ["HOSTED_URL"] },
  });
  assert.deepEqual(await change("Both", address), {
    op: "setUpTool",
    outcome: {
      status: "refused",
      detail:
        "Saved for the address before this change: HOSTED_API_KEY. Give each again with the new address.",
    },
  });
  assert.deepEqual(writes, []);

  const env = "/api/tools/toolsets/web/env";
  const pick = (provider: string) => ["PUT", "/api/tools/toolsets/web/provider", { provider }];
  const done = (reply: Awaited<ReturnType<typeof change>>) =>
    assert.equal(reply.op === "setUpTool" && reply.outcome.status, "done");
  done(await change("Own server", address));
  const both = { ...address, HOSTED_API_KEY: randomBytes(12).toString("hex") };
  done(await change("Both", both));
  kept = false;
  done(await change("Own server", address));
  assert.deepEqual(writes, [
    ["DELETE", "/api/env", { key: "HOSTED_API_KEY" }],
    ["PUT", env, { env: address }],
    pick("Own server"),
    ["PUT", env, { env: both }],
    pick("Both"),
    ["PUT", env, { env: address }],
    pick("Own server"),
  ]);
});

test("each home scans before installing even when profiles and skill names match", async () => {
  const calls: string[] = [];
  function catalog(policy: "allow" | "block") {
    const hub = home();
    hub.api.request = async (method, path, request) => {
      calls.push(`${policy} ${request.profile} ${method} ${path}`);
      if (path === "/api/skills/hub/scan") {
        assert.deepEqual(request.query, { identifier: "catalog/notes" });
        return request.schema.parse({ policy, verdict: policy, findings: [] });
      }
      assert.deepEqual(request.body, { identifier: "catalog/notes" });
      return request.schema.parse({ name: "install-notes" });
    };
    return hub;
  }
  const action = { op: "hubInstall", identifier: "catalog/notes" } as const;
  assert.deepEqual(await executeTool(catalog("block"), "ada", action), {
    op: "hubInstall",
    action: null,
  });
  assert.deepEqual(await executeTool(catalog("allow"), "ada", action), {
    op: "hubInstall",
    action: "install-notes",
  });
  assert.deepEqual(calls, [
    "block ada GET /api/skills/hub/scan",
    "allow ada GET /api/skills/hub/scan",
    "allow ada POST /api/skills/hub/install",
  ]);
});

test("a cancelled catalog install remains failed on that home after another home starts the same job", async () => {
  const stopped = home();
  const running = home();
  let starts = 0;
  for (const hub of [stopped, running]) {
    hub.api.request = async (method, path, request) => {
      assert.equal(request.profile, "ada");
      if (path === "/api/skills/hub/scan")
        return request.schema.parse({ policy: "allow", verdict: "allow", findings: [] });
      if (path === "/api/skills/hub/install") {
        assert.equal(method, "POST");
        starts++;
        return request.schema.parse({ name: "install-notes" });
      }
      assert.equal(path, "/api/actions/install-notes/status");
      return request.schema.parse(
        hub === stopped ? { running: false, exit_code: 130 } : { running: true },
      );
    };
    await executeTool(hub, "ada", { op: "hubInstall", identifier: "catalog/notes" });
  }
  const progress = { op: "hubInstallState", action: "install-notes" } as const;
  assert.deepEqual(await executeTool(stopped, "ada", progress), {
    op: progress.op,
    state: "failed",
  });
  assert.deepEqual(await executeTool(running, "ada", progress), {
    op: progress.op,
    state: "running",
  });
  assert.equal(starts, 2);
});

test("a missing install on this profile stays missing and commands cannot override the profile", async () => {
  const hub = home();
  const progress = { op: "hubInstallState", action: "install-notes" } as const;
  assert.equal(toolAction.safeParse({ ...progress, profile: "bora" }).success, false);
  assert.equal(toolAction.safeParse({ op: "pluginInstall", name: "--force" }).success, false);
  hub.api.request = async (_method, path, request) => {
    assert.equal(path, "/api/actions/install-notes/status");
    if (request.profile === "ada") throw new HermesApiError("Missing", 404);
    return request.schema.parse({ running: true });
  };
  await assert.rejects(
    executeTool(hub, "ada", progress),
    (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND",
  );
  assert.deepEqual(await executeTool(hub, "bora", progress), {
    op: "hubInstallState",
    state: "running",
  });
});
