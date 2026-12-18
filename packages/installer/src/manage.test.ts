import assert from "node:assert/strict";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "./layout.ts";
import { rollback, status, uninstall } from "./manage.ts";
import { readInstallation, readState, writeState, type InstallState } from "./state.ts";
import { createTranslate } from "./strings.ts";
import type { Ui } from "./ui.ts";

async function recordingUi(front: "terminal" | "app") {
  const said: string[] = [];
  const say = (text: string) => void said.push(text);
  const ui: Ui = {
    attended: false,
    t: await createTranslate("en", front),
    intro: say,
    outro: say,
    step: say,
    info: say,
    ok: say,
    warn: say,
    fail: say,
    note: say,
    address: say,
    select: () => Promise.reject(new Error("no question expected")),
    confirm: () => Promise.reject(new Error("no question expected")),
    text: () => Promise.reject(new Error("no question expected")),
    secret: () => Promise.reject(new Error("no question expected")),
    task: async (_text, work, done) => {
      const result = await work();
      if (done) say(done(result));
      return result;
    },
    attach: () => Promise.resolve(0),
  };
  return { ui, said };
}

test("an uninstalled Novogent keeps its state for onboard but is no longer installed", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-installer-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const layout = layoutOf(home);
  const version = join(layout.versions, "0.0.1", "node_modules", "novogent");
  mkdirSync(version, { recursive: true });
  symlinkSync(version, layout.current);
  const now = new Date().toISOString();
  const state: InstallState = {
    schema: 1,
    version: "0.0.1",
    language: "en",
    port: 5731,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "separate",
      bin: "hermes",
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
  writeState(layout, state);
  assert.equal(readInstallation(layout)?.version, "0.0.1");

  const app = await recordingUi("app");
  assert.equal(await uninstall(app.ui, home, false), 0);
  assert.equal(readInstallation(layout), null);
  assert.equal(readState(layout)?.workspace, state.workspace);
  assert.match(app.said.at(-1) ?? "", /installing Novogent on this computer again finds it/);

  const terminal = await recordingUi("terminal");
  assert.equal(await status(terminal.ui, home), 1);
  assert.match(terminal.said.at(-1) ?? "", /is not installed in .* \(novogent onboard\)/);
});

test("a rollback has the running gateway load the plugin again for the Bots that have it", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-installer-"));
  const hermes = mkdtempSync(join(tmpdir(), "novogent-hermes-"));
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(hermes, { recursive: true, force: true });
  });
  const layout = layoutOf(home);
  for (const version of ["0.0.1", "0.0.2"]) {
    const root = join(layout.versions, version, "node_modules", "novogent");
    mkdirSync(join(root, "hermes-plugin"), { recursive: true });
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "novogent", version }));
  }
  const older = new Date(Date.now() - 60_000);
  utimesSync(join(layout.versions, "0.0.1"), older, older);
  symlinkSync(join(layout.versions, "0.0.2", "node_modules", "novogent"), layout.current);
  writeFileSync(join(hermes, "config.yaml"), "");
  mkdirSync(join(hermes, "plugins"));
  symlinkSync(join(layout.current, "hermes-plugin"), join(hermes, "plugins", "novogent"));
  mkdirSync(join(hermes, "profiles", "bora"), { recursive: true });

  // The gateway's control socket as Hermes answers `reload-plugins`, one line each way.
  const asked: unknown[] = [];
  const gateway = createServer((socket) =>
    socket.once("data", (line) => {
      asked.push(JSON.parse(line.toString("utf8")));
      socket.end(
        `${JSON.stringify({ ok: true, protocol: 1, id: 1, result: { reloaded: true } })}\n`,
      );
    }),
  );
  await new Promise<void>((resolve) => gateway.listen(join(hermes, "gateway.sock"), resolve));
  chmodSync(join(hermes, "gateway.sock"), 0o600);
  t.after(() => gateway.close());

  const now = new Date().toISOString();
  writeState(layout, {
    schema: 1,
    version: "0.0.2",
    language: "en",
    port: 5731,
    workspace: join(home, "workspace"),
    hermes: {
      mode: "separate",
      bin: "hermes",
      agentDir: home,
      home: hermes,
      lockDir: null,
      version: null,
    },
    node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: now,
    updatedAt: now,
  });

  const { ui, said } = await recordingUi("terminal");
  assert.equal(await rollback(ui, home), 0);
  assert.equal(readInstallation(layout)?.version, "0.0.1");
  assert.ok(said.includes("Hermes runs the new plugin for 1 Bot"), said.join("\n"));
  assert.deepEqual(asked, [
    { protocol: 1, id: 1, verb: "reload-plugins", params: { home: realpathSync(hermes) } },
  ]);
});

test("removing Novogent stops the gateway of its own Hermes home, never a person's own", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-installer-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const layout = layoutOf(home);
  // Stands in for `hermes`: notes the home, the lock folder and the arguments of every run.
  const calls = join(home, "calls");
  const bin = join(home, "hermes");
  writeFileSync(bin, `#!/bin/sh\necho "$HERMES_HOME $HERMES_GATEWAY_LOCK_DIR $*" >> '${calls}'\n`);
  chmodSync(bin, 0o755);
  const hermes = join(home, "hermes-home");
  const locks = join(home, "hermes-locks");
  const now = new Date().toISOString();
  for (const mode of ["existing", "separate"] as const) {
    const version = join(layout.versions, "0.0.1", "node_modules", "novogent");
    mkdirSync(version, { recursive: true });
    symlinkSync(version, layout.current);
    writeState(layout, {
      schema: 1,
      version: "0.0.1",
      language: "en",
      port: 5731,
      workspace: join(home, "workspace"),
      hermes: { mode, bin, agentDir: home, home: hermes, lockDir: locks, version: null },
      node: { source: "system", folder: "/usr/bin", version: "24.15.0" },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: now,
      updatedAt: now,
    });
    const { ui } = await recordingUi("terminal");
    assert.equal(await uninstall(ui, home, false), 0);
  }
  assert.deepEqual(readFileSync(calls, "utf8").trim().split("\n"), [
    `${hermes} ${locks} gateway stop --yes`,
  ]);
});
