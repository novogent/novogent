import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { AccessError, changeAccess } from "./access-change.ts";
import { layoutOf } from "./layout.ts";
import { readEnvFile, readState, writeState, type InstallState } from "./state.ts";

/** An installation without a service: a change is saved and applies at the server's next start. */
function installation() {
  const home = mkdtempSync(join(tmpdir(), "novogent-access-"));
  const layout = layoutOf(home);
  mkdirSync(join(home, "versions", "v1"), { recursive: true });
  symlinkSync(join(home, "versions", "v1"), layout.current);
  const state: InstallState = {
    schema: 1,
    version: "0.0.1",
    language: "en",
    port: 5841,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "separate",
      bin: "/usr/bin/hermes",
      agentDir: "/opt/hermes",
      home: layout.hermesHome,
      lockDir: layout.hermesLocks,
      version: null,
    },
    node: { source: "system", folder: "/opt/node/bin", version: "24.0.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  writeState(layout, state);
  writeFileSync(layout.env, "PATH=/opt/node/bin:/usr/bin\nPORT=5841\nHOST=127.0.0.1\n");
  return { home, layout };
}

const quiet = {
  step: <T>(_step: string, work: () => Promise<T>) => work(),
  signIn: () => Promise.resolve(false),
};

test("a change to an own domain is saved and keeps the rest of the server's settings", async () => {
  const { home, layout } = installation();
  try {
    const { plan, addresses, restarts } = await changeAccess(
      home,
      { kind: "proxy", url: "https://novogent.example.test/", remote: null },
      quiet,
    );
    assert.equal(plan.url, "https://novogent.example.test");
    assert.deepEqual(addresses, [
      "https://novogent.example.test",
      "http://localhost:5841",
      "http://127.0.0.1:5841",
    ]);
    assert.equal(restarts, false);
    const env = readEnvFile(layout.env);
    assert.equal(env.PATH, "/opt/node/bin:/usr/bin");
    assert.equal(env.NOVOGENT_URL, "https://novogent.example.test");
    assert.equal(readState(layout)?.access.kind, "proxy");
    assert.match(
      readFileSync(join(home, "proxy", "Caddyfile"), "utf8"),
      /reverse_proxy 127\.0\.0\.1:5841/,
    );
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("a proxy on another machine is the one the server believes, until access changes", async () => {
  const { home, layout } = installation();
  try {
    const url = "https://novogent.example.test";
    await assert.rejects(
      changeAccess(home, { kind: "proxy", url, remote: "proxy.example.test" }, quiet),
      (error: unknown) => error instanceof AccessError && error.problem === "proxyAddress",
    );
    await changeAccess(home, { kind: "proxy", url, remote: "192.168.1.10" }, quiet);
    const env = readEnvFile(layout.env);
    assert.equal(env.HOST, "0.0.0.0");
    assert.equal(env.TRUSTED_PROXIES, "192.168.1.10");
    await changeAccess(home, { kind: "local" }, quiet);
    assert.equal(readEnvFile(layout.env).TRUSTED_PROXIES, undefined);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("a malformed answer changes nothing", async () => {
  const { home, layout } = installation();
  try {
    const before = readFileSync(layout.env, "utf8");
    await assert.rejects(
      changeAccess(
        home,
        { kind: "cloudflare-token", hostname: "novogent.example.test", token: "short" },
        quiet,
      ),
      (error: unknown) => error instanceof AccessError && error.problem === "token",
    );
    assert.equal(readFileSync(layout.env, "utf8"), before);
    assert.equal(readState(layout)?.access.kind, "local");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
