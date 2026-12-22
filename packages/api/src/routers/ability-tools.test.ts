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
let as: (who: "bot" | "owner") => { context: Context };

const family = (name: string) => ({
  name,
  label: name,
  description: "",
  enabled: false,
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
  hub.api.request = async (method, path, input) => {
    const answer = () => {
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
});
