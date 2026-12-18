import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "./layout.ts";
import { writeHermesEnv } from "./server-env.ts";
import { readEnvFile, writeEnvFile, type InstallState } from "./state.ts";

test("the server's Hermes settings are rewritten only when they change", (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-env-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const layout = layoutOf(home);
  writeEnvFile(layout.env, { PORT: "5731" });
  const now = new Date().toISOString();
  const state: InstallState = {
    schema: 1,
    version: "0.0.1",
    language: "en",
    port: 5731,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "existing",
      bin: "/old/hermes",
      agentDir: home,
      home: null,
      lockDir: null,
      version: null,
    },
    node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: now,
    updatedAt: now,
  };

  assert.equal(writeHermesEnv(layout, state), true);
  assert.equal(writeHermesEnv(layout, state), false);
  const moved = { ...state, hermes: { ...state.hermes, bin: "/new/hermes" } };
  assert.equal(writeHermesEnv(layout, moved), true);
  const env = readEnvFile(layout.env);
  assert.equal(env.HERMES_BIN, "/new/hermes");
  assert.equal(env.PORT, "5731");
});
