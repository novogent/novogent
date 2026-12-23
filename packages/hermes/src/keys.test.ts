import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import { HermesApiError } from "./api";
import {
  addBotKey,
  botKeys,
  KeyNameRefused,
  KeyNameTaken,
  KeyNotHeld,
  removeBotKey,
  replaceBotKey,
} from "./keys";

// The API host's answers as Hermes 1.0.7 gives them for `/api/env?profile=` (names and flags, never
// a value) and `/api/config?profile=` (a server's settings name its key, as Hermes writes them).

const env = {
  MCP_NOVOGENT_NOTES_API_KEY: {
    is_set: true,
    is_password: true,
    description: "",
    category: "custom",
  },
  OPENROUTER_API_KEY: {
    is_set: true,
    is_password: true,
    description: "OpenRouter API key",
    provider_label: "OpenRouter",
  },
  NOTION_TOKEN: { is_set: true, is_password: true, description: "", category: "custom" },
  ANTHROPIC_API_KEY: { is_set: false, is_password: true, description: "Anthropic API key" },
  TELEGRAM_BOT_TOKEN: { is_set: true, is_password: true, channel_managed: true },
  HERMES_OPTIONAL_MCPS: { is_set: true, is_password: true, category: "custom" },
  TERMINAL_ENV: { is_set: true, is_password: false, description: "Terminal backend" },
};
const config = {
  terminal: { env_passthrough: ["OLD_FEED_TOKEN"] },
  mcp_servers: {
    "novogent-notes": {
      url: "http://127.0.0.1:5734/mcp",
      headers: { Authorization: "Bearer ${MCP_NOVOGENT_NOTES_API_KEY}" },
    },
    linear: { url: "https://mcp.linear.app/mcp", auth: "oauth" },
    // A key under a name of its own, which no rule for the server's name finds.
    notion: {
      command: "npx",
      args: ["-y", "notion-mcp"],
      env: { NOTION_TOKEN: "${env:NOTION_TOKEN}" },
    },
  },
};
/** Hermes's merged view (`include_defaults`, its default) with every reference filled in. */
const merged = JSON.parse(
  JSON.stringify(config).replace(/\$\{(?:env:)?[A-Z_]+\}/g, "secret-value"),
) as typeof config;

/** A stand-in for the API host that records every call it gets. */
function host(refuseDelete?: number) {
  const calls: { method: string; path: string; profile?: string; body?: unknown }[] = [];
  return {
    calls,
    api: {
      request<T>(
        method: string,
        path: string,
        request: {
          schema: z.ZodType<T>;
          profile?: string;
          body?: unknown;
          query?: Record<string, unknown>;
        },
      ): Promise<T> {
        calls.push({ method, path, profile: request.profile, body: request.body });
        return Promise.resolve().then(() => {
          if (path === "/api/env" && method === "GET") return request.schema.parse(env);
          if (path === "/api/config" && method === "GET")
            return request.schema.parse(
              request.query?.include_defaults === false ? config : merged,
            );
          if (method === "DELETE" && refuseDelete)
            throw new HermesApiError("not found", refuseDelete, { detail: "not found" });
          return request.schema.parse({ ok: true });
        });
      },
      fetch: () => Promise.reject(new Error("not used")),
    },
  };
}

test("a Bot's keys are its set secrets, each with the connection or service it opens", async () => {
  const { api, calls } = host();
  assert.deepEqual(await botKeys(api, "bora"), [
    {
      name: "MCP_NOVOGENT_NOTES_API_KEY",
      connection: "novogent-notes",
      provider: null,
      description: "",
      commands: false,
    },
    {
      name: "NOTION_TOKEN",
      connection: "notion",
      provider: null,
      description: "",
      commands: false,
    },
    {
      name: "OPENROUTER_API_KEY",
      connection: null,
      provider: "OpenRouter",
      description: "OpenRouter API key",
      commands: false,
    },
  ]);
  assert.ok(calls.every((call) => call.profile === "bora"));
});

test("only a key the Bot holds is replaced or removed; any other name reaches nothing", async () => {
  const { api, calls } = host();
  for (const name of ["TERMINAL_ENV", "HERMES_OPTIONAL_MCPS", "TELEGRAM_BOT_TOKEN", "NOPE"]) {
    await assert.rejects(replaceBotKey(api, "bora", name, "x"), KeyNotHeld);
    await assert.rejects(removeBotKey(api, "bora", name), KeyNotHeld);
  }
  assert.ok(calls.every((call) => call.method === "GET"));

  const replaced = await replaceBotKey(api, "bora", "MCP_NOVOGENT_NOTES_API_KEY", "nk-new");
  assert.equal(
    replaced.connection,
    "novogent-notes",
    "the key names the connection to connect again",
  );
  const put = calls.find((call) => call.method === "PUT");
  assert.deepEqual(put, {
    method: "PUT",
    path: "/api/env",
    profile: "bora",
    body: { key: "MCP_NOVOGENT_NOTES_API_KEY", value: "nk-new" },
  });
  assert.equal((await removeBotKey(api, "bora", "OPENROUTER_API_KEY")).removed, true);
});

test("a key Hermes already lost reads as not removed", async () => {
  const { api } = host(404);
  assert.equal((await removeBotKey(api, "bora", "OPENROUTER_API_KEY")).removed, false);
});

test("a new key is stored under its name and put on the list the Bot's commands read", async () => {
  const { api, calls } = host();
  const added = await addBotKey(api, "bora", "SHOP_ADMIN_TOKEN", "st-1");
  assert.equal(added.commands, true);
  assert.deepEqual(
    calls.filter((call) => call.method === "PUT"),
    [
      {
        method: "PUT",
        path: "/api/env",
        profile: "bora",
        body: { key: "SHOP_ADMIN_TOKEN", value: "st-1" },
      },
      {
        method: "PUT",
        path: "/api/config",
        profile: "bora",
        body: { config: { terminal: { env_passthrough: ["OLD_FEED_TOKEN", "SHOP_ADMIN_TOKEN"] } } },
      },
    ],
  );
});

test("a name that is a setting or that Hermes already knows holds no new key", async () => {
  const { api, calls } = host();
  for (const name of ["PATH", "HERMES_HOME", "LD_PRELOAD", "HTTPS_PROXY", "shop_token", "A"])
    await assert.rejects(addBotKey(api, "bora", name, "x"), KeyNameRefused);
  for (const name of ["OPENROUTER_BASE_URL", "OPENAI_API_BASE", "BROWSERBASE_BASE_URL"])
    await assert.rejects(addBotKey(api, "bora", name, "https://example.com"), KeyNameRefused);
  assert.equal(calls.length, 0, "a refused name reaches nothing");
  for (const name of ["OPENROUTER_API_KEY", "ANTHROPIC_API_KEY", "TELEGRAM_BOT_TOKEN"])
    await assert.rejects(addBotKey(api, "bora", name, "x"), KeyNameTaken);
  assert.ok(calls.every((call) => call.method === "GET"));
  assert.equal((await addBotKey(api, "bora", "DATABASE_URL", "x")).name, "DATABASE_URL");
});
