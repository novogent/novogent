import assert from "node:assert/strict";
import { test } from "node:test";

import { hermesProcessEnv, parseVersionOutput } from "./install.ts";

test("a Hermes child never receives the server's own secrets", () => {
  const env = hermesProcessEnv(
    { home: "/srv/company/hermes" },
    {
      PATH: "/usr/bin",
      HOME: "/home/novogent",
      LC_ALL: "tr_TR.UTF-8",
      NODE_USE_SYSTEM_CA: "1",
      HERMES_BIN: "/opt/hermes/bin/hermes",
      HERMES_HOME: "/ignored",
      HERMES_ACTION_ID: "action-of-another-process",
      BETTER_AUTH_SECRET: "server-only",
      DATABASE_URL: "file:company.db",
      CORS_ORIGIN: "https://novogent.example",
    },
  );
  assert.deepEqual(env, {
    PATH: "/usr/bin",
    HOME: "/home/novogent",
    LC_ALL: "tr_TR.UTF-8",
    NODE_USE_SYSTEM_CA: "1",
    HERMES_BIN: "/opt/hermes/bin/hermes",
    HERMES_HOME: "/srv/company/hermes",
  });
});

test("without a configured home the inherited HERMES_HOME stays", () => {
  const env = hermesProcessEnv({}, { PATH: "/usr/bin", HERMES_HOME: "/home/novogent/.hermes" });
  assert.equal(env.HERMES_HOME, "/home/novogent/.hermes");
});

test("hermes --version gives the version, channel and installation", () => {
  const info = parseVersionOutput(
    [
      "Hermes Agent v0.23.6 (2026.9.24) \u00b7 stable \u00b7 local a6d60eda2aa6",
      "Install directory: /opt/hermes/hermes-agent",
      "Install method: git",
      "Python: 3.14.9",
      "Up to date",
    ].join("\n"),
  );
  assert.deepEqual(info, {
    version: "0.23.6",
    channel: "stable",
    agentDir: "/opt/hermes/hermes-agent",
    method: "git",
    python: "3.14.9",
  });
});

test("output that is not Hermes's names no version", () => {
  assert.deepEqual(parseVersionOutput("hermes: command not found"), {});
});
