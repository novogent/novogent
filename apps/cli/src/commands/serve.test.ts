import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { DEFAULT_PORT, layoutOf, packageParts } from "@novogent/installer";
import { isStartRefused, markCompanyStarted } from "@novogent/installer/company-data";
import { assertOwnHome, serve, serverEnvironment } from "./serve.ts";

const home = mkdtempSync(join(tmpdir(), "novogent-serve-"));
const layout = layoutOf(home);
const pkg = packageParts("/opt/novogent");

test("an installation's settings fill the server's environment, loopback trusted", () => {
  writeFileSync(layout.env, "PORT=5741\nNOVOGENT_URL=https://novogent.example.com/\n");
  const env = serverEnvironment(layout, pkg, {});
  assert.equal(env.BETTER_AUTH_URL, "https://novogent.example.com");
  assert.equal(env.CORS_ORIGIN, "https://novogent.example.com");
  assert.equal(env.TRUSTED_ORIGINS, "http://localhost:5741,http://127.0.0.1:5741");
  assert.equal(env.NOVOGENT_HOOK_PORT, "5745");
  assert.equal(env.DATABASE_URL, `file:${layout.database}`);
  assert.equal(env.NOVOGENT_WEB_DIR, pkg.web);
  assert.equal(env.NOVOGENT_MIGRATIONS_DIR, pkg.migrations);
  assert.equal(env.NOVOGENT_TEMPLATES_DIR, pkg.templates);
});

test("the process's own variables win over the file (a container's settings)", () => {
  writeFileSync(layout.env, "NOVOGENT_URL=https://old.example.com\n");
  const env = serverEnvironment(layout, pkg, { NOVOGENT_URL: "https://new.example.com" });
  assert.equal(env.CORS_ORIGIN, "https://new.example.com");
  assert.equal(env.PORT, String(DEFAULT_PORT));
  assert.equal(env.NOVOGENT_HOOK_PORT, "5835");
});

test("the installation's record fills the Hermes settings novogent.env lacks", () => {
  const own = mkdtempSync(join(tmpdir(), "novogent-serve-own-"));
  const ownLayout = layoutOf(own);
  const now = new Date().toISOString();
  writeFileSync(
    ownLayout.state,
    JSON.stringify({
      schema: 1,
      version: "0.0.1",
      language: "en",
      port: 5741,
      workspace: join(own, "workspace"),
      hermes: {
        mode: "separate",
        bin: "/opt/hermes/bin/hermes",
        agentDir: "/opt/hermes/agent",
        home: join(own, "hermes"),
        lockDir: join(own, "locks"),
        version: "0.23.6",
      },
      node: { source: "system", folder: "/usr/bin", version: "24.0.0" },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: now,
      updatedAt: now,
    }),
  );
  writeFileSync(ownLayout.env, "PORT=5741\n");
  const env = serverEnvironment(ownLayout, pkg, {});
  assert.equal(env.HERMES_HOME, join(own, "hermes"));
  assert.equal(env.HERMES_GATEWAY_LOCK_DIR, join(own, "locks"));
  assert.equal(env.HERMES_BIN, "/opt/hermes/bin/hermes");
  assert.equal(env.NOVOGENT_WORKSPACE, join(own, "workspace"));
  // A line in novogent.env still wins, as the installer writes it.
  writeFileSync(ownLayout.env, "HERMES_HOME=/srv/hermes\n");
  assert.equal(serverEnvironment(ownLayout, pkg, {}).HERMES_HOME, "/srv/hermes");
});

test("the installer's PATH wins over the one the service manager gives", () => {
  writeFileSync(layout.env, "PATH=/hermes/node/bin:/usr/bin\n");
  assert.equal(
    serverEnvironment(layout, pkg, { PATH: "/usr/bin" }).PATH,
    "/hermes/node/bin:/usr/bin",
  );
  writeFileSync(layout.env, "PORT=5741\n");
  assert.equal(serverEnvironment(layout, pkg, { PATH: "/usr/bin" }).PATH, "/usr/bin");
});

test("an installation folder inside the Hermes home's company folder is refused", () => {
  assert.throws(() => assertOwnHome("/opt/data/novogent", "/opt/data"), /company folder/);
  assert.throws(() => assertOwnHome("/opt/data/novogent/server", "/opt/data"), /company folder/);
  assertOwnHome("/opt/data/.novogent", "/opt/data");
  assertOwnHome("/opt/data/novogent-two", "/opt/data");
});

test("a start without the company's database refuses before it makes a secret or an owner code", async (t) => {
  const lost = mkdtempSync(join(tmpdir(), "novogent-serve-lost-"));
  t.after(() => rmSync(lost, { recursive: true, force: true }));
  const files = layoutOf(lost);
  markCompanyStarted(lost);
  await assert.rejects(
    serve({ home: lost }),
    (error: unknown) => isStartRefused(error) && error.message.includes(files.database),
  );
  for (const file of [files.secret, files.ownerCode, files.database])
    assert.equal(existsSync(file), false, file);
});
