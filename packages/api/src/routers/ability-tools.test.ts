import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { abilityToolsRouter as abilities } from "./ability-tools";

// What a Bot whose own commands run in a container installs on the server: nothing, in an owner's
// turn either. A family whose service is ready installs nothing, so it still turns that one on.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let place: string;
let writes: string[];
let installing: boolean;
let as: (who: "bot" | "owner") => { context: Context };

const family = (name: string) => ({
  name,
  label: name,
  description: "",
  enabled: installing,
  configured: false,
  tools: [],
});
const service = (name: string, status: string) => ({
  name,
  env_vars: [],
  post_setup: "install-it",
  is_active: false,
  status,
});

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  writes = [];
  installing = false;
  hub.api.request = async (method, path, input) => {
    const answer = () => {
      if (path.startsWith("/api/plugins/novogent/tools/")) return { runs: {}, why: null };
      if (method !== "GET") {
        writes.push(`${method} ${path}`);
        return { ok: true, enabled: true, post_setup_started: null };
      }
      switch (path) {
        case "/api/tools/terminal/backends":
          return {
            active: place,
            backends: ["local", "docker"].map((name) => ({
              name,
              label: name,
              description: "",
              active: name === place,
              status: "ready",
              detail: "",
            })),
          };
        case "/api/tools/toolsets":
          return [family("computer_use"), family("web")];
        case "/api/env":
          return {};
        case "/api/actions/tools-post-setup/status":
          return { running: installing };
        case "/api/tools/toolsets/computer_use/config":
          return { providers: [service("Driver", "needs_setup")] };
        case "/api/tools/toolsets/web/config":
          return { providers: [service("Package", "needs_setup"), service("Hosted", "ready")] };
        default:
          throw new Error(`Unexpected request: ${method} ${path}`);
      }
    };
    return input.schema.parse(answer());
  };
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  const owner = await testPerson(store.db, "owner", { owner: true, on: [ada] });
  as = (who) => ({
    context: {
      db: store.db,
      trustedOrigins: [],
      hermes: async () => hub,
      ...(who === "bot"
        ? { session: null, bot: { profile: ada, person: owner.user } }
        : { session: owner }),
    },
  });
});
afterEach(() => {
  hub.close();
  store.close();
});

const refused = (error: unknown) =>
  error instanceof ORPCError &&
  error.code === "NEEDS_OWN_DEVICE" &&
  error.message.includes(`/bots/${ada}/abilities`);

test("a plugin's update that adds something waits for a person's yes, and Novogent's own plugin stays", async () => {
  const asked: Record<string, unknown>[] = [];
  Object.assign(hub.bot("ada"), {
    call: async (
      method: string,
      params: Record<string, unknown>,
      schema: { parse: (value: unknown) => unknown },
    ) => {
      if (method !== "plugins.manage") return {};
      asked.push(params);
      const row = (name: string) => ({ name, source: "user", update_available: true });
      switch (params.action) {
        case "list":
          return schema.parse({ plugins: [row("notes"), row("novogent"), row("novogent-memory")] });
        case "auto_update":
          return schema.parse({ auto_apply: params.enable ?? true });
        case "update":
          return schema.parse(
            params.accept_capabilities
              ? { ok: true, unchanged: false }
              : { ok: false, consent_required: true, delta_lines: ["tools: send_note"] },
          );
        default:
          return schema.parse({ ok: true });
      }
    },
  });
  place = "local";
  const owner = as("owner");
  const update = async (accept?: "adds") => {
    const { job } = await call(
      abilities.updatePlugins,
      { botId: ada, name: "notes", ...(accept ? { accept } : {}) },
      owner,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    return call(abilities.pluginUpdateState, { botId: ada, job }, owner);
  };

  assert.deepEqual(await call(abilities.pluginUpdates, { botId: ada }, owner), {
    auto: true,
    available: [{ name: "notes", version: null }],
  });
  assert.deepEqual(await update(), {
    state: "done",
    results: [{ name: "notes", state: "adds", notes: ["tools: send_note"] }],
  });
  await assert.rejects(
    call(abilities.updatePlugins, { botId: ada, name: "notes", accept: "adds" }, as("bot")),
    refused,
  );
  assert.equal((await update("adds")).results[0]?.state, "updated");

  await assert.rejects(call(abilities.updatePlugins, { botId: ada, name: "novogent" }, owner));
  await assert.rejects(
    call(abilities.removePlugin, { botId: ada, name: "novogent-memory" }, owner),
    { code: "NOT_FOUND" },
  );
  assert.ok(!asked.some(({ action }) => action === "remove"));
  await call(abilities.removePlugin, { botId: ada, name: "notes" }, owner);
  assert.deepEqual(asked.at(-1), { action: "remove", name: "notes" });
});

test("a Bot whose commands run in a container installs no plugin and no tool's program", async () => {
  place = "docker";
  const turnOn = { botId: ada, name: "computer_use", on: true };
  const pick = { botId: ada, name: "web", service: "Package" };
  await assert.rejects(
    call(abilities.pluginInstall, { botId: ada, name: "a11y-lens" }, as("bot")),
    refused,
  );
  await assert.rejects(call(abilities.setTool, turnOn, as("bot")), refused);
  await assert.rejects(call(abilities.setUpTool, pick, as("bot")), refused);
  assert.deepEqual(writes, []);

  await call(abilities.setTool, { ...turnOn, name: "web" }, as("bot"));
  await call(abilities.setTool, turnOn, as("owner"));
  place = "local";
  await call(abilities.setTool, turnOn, as("bot"));
  assert.deepEqual(writes, [
    "PUT /api/tools/toolsets/web",
    "PUT /api/tools/toolsets/computer_use",
    "PUT /api/tools/toolsets/computer_use",
  ]);

  // Asked again while its program installs, it answers how that goes and starts no second install.
  installing = true;
  assert.deepEqual(await call(abilities.setTool, turnOn, as("bot")), {
    on: true,
    ready: false,
    settingUp: true,
    why: null,
  });
  assert.equal(writes.length, 3);
});
