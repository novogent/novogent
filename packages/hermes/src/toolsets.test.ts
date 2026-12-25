import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import { HermesApiError } from "./api";
import {
  readToolsetSetup,
  secretKeys,
  ServiceElsewhere,
  ServiceValueRefused,
  ServiceValueUnknown,
  setToolsetEnabled,
  setUpToolset,
  toolsetStanding,
} from "./toolsets";

// The API host's answers as Hermes 1.0.5 gives them for a profile's toolsets
// (`hermes_cli/web_routers/tools.py`) and its `/api/env` flags: names and marks, never a value.

const toolsets = [
  {
    name: "browser",
    label: "Browser Automation",
    description: "",
    enabled: false,
    configured: false,
    tools: ["browser_navigate"],
  },
];
const config = {
  name: "browser",
  has_category: true,
  active_provider: null,
  providers: [
    {
      name: "Local Browser",
      badge: "free",
      tag: "Headless Chromium, no API key needed",
      env_vars: [],
      post_setup: "chromium",
      is_active: true,
      status: "needs_setup",
    },
    {
      name: "Browserbase",
      tag: "Cloud browser",
      env_vars: [
        {
          key: "BROWSERBASE_API_KEY",
          prompt: "Browserbase API key",
          url: "https://browserbase.com/",
          default: null,
          is_set: false,
        },
        {
          key: "BROWSERBASE_PROJECT_ID",
          prompt: "Browserbase project ID",
          url: "javascript:alert(1)",
          is_set: false,
        },
        { key: "BROWSERBASE_REGION", prompt: "Region", default: "us-west-2", is_set: false },
      ],
      post_setup: "browserbase",
      is_active: false,
      status: "needs_keys",
    },
    {
      name: "Nous Subscription (Browser Use cloud)",
      tag: "Managed",
      env_vars: [],
      post_setup: "browserbase",
      is_active: false,
      status: "needs_auth",
    },
  ],
};
const env = {
  BROWSERBASE_API_KEY: { is_set: false, is_password: true },
  BROWSERBASE_PROJECT_ID: { is_set: false, is_password: false },
};

/** A stand-in for the API host that records every call; `refuseEnv` answers the env write 400. */
function host(refuseEnv = false) {
  const calls: { method: string; path: string; profile?: string; body?: unknown }[] = [];
  let on = false;
  return {
    calls,
    api: {
      request<T>(
        method: string,
        path: string,
        request: { schema: z.ZodType<T>; profile?: string; body?: unknown },
      ): Promise<T> {
        calls.push({ method, path, profile: request.profile, body: request.body });
        return Promise.resolve().then(() => {
          if (path === "/api/tools/toolsets")
            return request.schema.parse([{ ...toolsets[0], enabled: on, configured: on }]);
          if (path === "/api/tools/toolsets/browser/config") return request.schema.parse(config);
          if (path === "/api/env") return request.schema.parse(env);
          if (path === "/api/tools/toolsets/browser/env" && refuseEnv)
            throw new HermesApiError("refused", 400, { detail: "Refusing a redacted value" });
          if (path === "/api/tools/toolsets/browser" && method === "PUT") {
            on = true;
            return request.schema.parse({ ok: true, enabled: true, post_setup_started: null });
          }
          return request.schema.parse({ ok: true });
        });
      },
    },
  };
}

test("a toolset's services say what each needs, which values are secrets and which is in use", async () => {
  const { api } = host();
  const setup = await readToolsetSetup(api, "bora", "browser");
  assert.deepEqual(
    setup.services.map((service) => [service.name, service.state, service.chosen]),
    [
      ["Local Browser", "install", true],
      ["Browserbase", "values", false],
      ["Nous Subscription (Browser Use cloud)", "elsewhere", false],
    ],
  );
  assert.deepEqual(
    setup.services[1]?.fields.map((field) => [
      field.key,
      field.secret,
      field.url,
      field.placeholder,
    ]),
    [
      ["BROWSERBASE_API_KEY", true, "https://browserbase.com/", null],
      ["BROWSERBASE_PROJECT_ID", false, null, null],
      // Hermes does not mark it, so only a person gives it.
      ["BROWSERBASE_REGION", true, null, "us-west-2"],
    ],
  );
  assert.deepEqual(
    secretKeys(setup, "Browserbase", ["BROWSERBASE_API_KEY", "BROWSERBASE_PROJECT_ID", "OTHER"]),
    ["BROWSERBASE_API_KEY", "OTHER"],
  );
});

test("setting a service up writes its values, picks it and turns the toolset on when asked", async () => {
  const { api, calls } = host();
  const setup = await readToolsetSetup(api, "bora", "browser");
  calls.length = 0;
  const values = { BROWSERBASE_API_KEY: "bb-key", BROWSERBASE_PROJECT_ID: "proj" };
  assert.deepEqual(
    await setUpToolset(api, "bora", setup, { service: "Browserbase", values, turnOn: true }),
    { on: true, ready: true, settingUp: false },
  );
  assert.deepEqual(
    calls.map((call) => [call.method, call.path, call.profile, call.body]),
    [
      ["PUT", "/api/tools/toolsets/browser/env", "bora", { env: values }],
      ["PUT", "/api/tools/toolsets/browser/provider", "bora", { provider: "Browserbase" }],
      ["PUT", "/api/tools/toolsets/browser", "bora", { enabled: true }],
      [
        "POST",
        "/api/plugins/novogent/tools/routines",
        undefined,
        { profile: "bora", name: "browser", enabled: true },
      ],
      ["GET", "/api/tools/toolsets", "bora", undefined],
    ],
  );

  // A service waiting for its install starts it; the toolset stays as it was when not asked.
  const install = host();
  const fresh = await readToolsetSetup(install.api, "bora", "browser");
  install.calls.length = 0;
  const result = await setUpToolset(install.api, "bora", fresh, {
    service: "Local Browser",
    values: {},
    turnOn: false,
  });
  assert.deepEqual(result, { on: false, ready: false, settingUp: true });
  assert.deepEqual(
    install.calls.filter((call) => call.method !== "GET").map((call) => [call.path, call.body]),
    [
      ["/api/tools/toolsets/browser/provider", { provider: "Local Browser" }],
      ["/api/tools/toolsets/browser/post-setup", { key: "chromium" }],
    ],
  );
});

/** An API host whose switch and suppression list behave as Hermes 1.0.8's do; `down` fails the switch. */
function switchHost(disabled: string | string[], down = false) {
  const on = new Set(["web", "browser", "stt", "kanban", "alpha", "beta"]);
  const state = { disabled, writes: [] as string[] };
  const row = (name: string, tools: string[]) => ({
    name,
    label: name,
    description: "",
    enabled: on.has(name),
    configured: true,
    tools,
  });
  const request = <T>(
    method: string,
    path: string,
    request: { schema: z.ZodType<T>; body?: unknown },
  ): Promise<T> =>
    Promise.resolve().then(() => {
      if (method === "PUT") state.writes.push(path);
      if (path === "/api/tools/toolsets")
        return request.schema.parse([
          row("web", ["web_search"]),
          row("browser", ["browser_navigate"]),
          row("stt", []),
          row("kanban", ["kanban_show"]),
          row("alpha", ["shared", "alpha_run"]),
          row("beta", ["shared"]),
        ]);
      if (path === "/api/config" && method === "GET")
        return request.schema.parse({ agent: { disabled_toolsets: state.disabled } });
      if (path === "/api/config") {
        const body = request.body as { config: { agent: { disabled_toolsets: string[] } } };
        state.disabled = body.config.agent.disabled_toolsets;
        return request.schema.parse({ ok: true });
      }
      if (down) throw new HermesApiError("down", 500, null);
      const { enabled } = request.body as { enabled: boolean };
      const name = path.split("/").at(-1) ?? "";
      if (enabled) on.add(name);
      else on.delete(name);
      return request.schema.parse({ ok: true, enabled });
    });
  return { state, api: { request } };
}

test("a toolset turned off is suppressed on every platform, beside the names already listed", async () => {
  const { state, api } = switchHost("['moa', \"other\"]");
  // Two switches at once keep both names.
  await Promise.all([
    setToolsetEnabled(api, "ada", "web", false),
    setToolsetEnabled(api, "ada", "browser", false),
  ]);
  assert.deepEqual(state.disabled, ["moa", "other", "web", "browser"]);

  // Turning one on is Hermes's one write, which clears the name itself.
  state.writes.length = 0;
  await setToolsetEnabled(api, "ada", "web", true);
  assert.deepEqual(state.writes, ["/api/tools/toolsets/web"]);
});

test("a toolset is not suppressed when that would take away more than its own tools", async () => {
  const { state, api } = switchHost([]);
  // No tools of its own, needed for board cards, and one sharing a tool with another that is on.
  for (const name of ["stt", "kanban", "alpha"]) await setToolsetEnabled(api, "ada", name, false);
  assert.deepEqual(state.disabled, []);
  assert.equal(state.writes.length, 3);
});

test("a switch that fails half way says so and leaves the toolset suppressed, never on", async () => {
  const { state, api } = switchHost([], true);
  await assert.rejects(setToolsetEnabled(api, "ada", "web", false), HermesApiError);
  assert.deepEqual(state.disabled, ["web"]);
});

test("a toolset Hermes calls configured is not ready where its check fails or its program is missing", async () => {
  const stands = (runs: Record<string, boolean>, state: "ready" | "install", action: object) =>
    toolsetStanding(
      {
        request: async (_method, path, request) =>
          request.schema.parse(
            path.endsWith("/check") ? { runs, why: runs.browser ? null : "No screen." } : action,
          ),
      },
      "ada",
      {
        name: "browser",
        on: true,
        ready: true,
        services: [
          { name: "Local", about: "", state, chosen: true, fields: [], install: "chromium" },
        ],
      },
    );
  assert.deepEqual(await stands({ browser: true }, "ready", {}), {
    ready: true,
    settingUp: false,
    why: null,
  });
  assert.deepEqual(await stands({ browser: false }, "ready", {}), {
    ready: false,
    settingUp: false,
    why: "No screen.",
  });
  assert.deepEqual(await stands({ browser: true }, "install", { running: true }), {
    ready: false,
    settingUp: true,
    why: null,
  });
  assert.deepEqual(await stands({ browser: true }, "install", { running: false, exit_code: 1 }), {
    ready: false,
    settingUp: false,
    why: "The program of Local is not installed. The last install on this server failed.",
  });
});

test("a service set up elsewhere, a value it does not read and a value Hermes refuses write nothing more", async () => {
  const { api, calls } = host(true);
  const setup = await readToolsetSetup(api, "bora", "browser");
  calls.length = 0;
  const turnOn = false;
  await assert.rejects(
    setUpToolset(api, "bora", setup, {
      service: "Nous Subscription (Browser Use cloud)",
      values: {},
      turnOn,
    }),
    ServiceElsewhere,
  );
  await assert.rejects(
    setUpToolset(api, "bora", setup, { service: "Browserbase", values: { FAL_KEY: "x" }, turnOn }),
    (error) => error instanceof ServiceValueUnknown && error.keys.join() === "FAL_KEY",
  );
  assert.equal(calls.length, 0, "neither reaches Hermes");
  await assert.rejects(
    setUpToolset(api, "bora", setup, {
      service: "Browserbase",
      values: { BROWSERBASE_API_KEY: "***" },
      turnOn,
    }),
    (error) => error instanceof ServiceValueRefused && error.detail === "Refusing a redacted value",
  );
  assert.ok(!calls.some((call) => call.path.endsWith("/provider")), "nothing is picked");
});
