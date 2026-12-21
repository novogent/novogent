import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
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
import { test, type TestContext } from "node:test";

import { GATEWAY_CLIENT_PATH } from "@novogent/hermes/install";

import { companionLayout, markCompanionConnected, saveCompanion } from "./companion-config.ts";
import { maintainCompanion } from "./companion-maintenance.ts";
import { layoutOf } from "./layout.ts";
import { rollback, status, uninstall } from "./manage.ts";
import { readInstallation, readState, writeState, type InstallState } from "./state.ts";
import { activate, activeVersion, installedRoot } from "./steps/app.ts";
import type { Services } from "./steps/service.ts";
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

async function pairedMachine(t: TestContext) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "novogent-maintain-")));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const { ui, said } = await recordingUi("terminal");
  const address = "studio";
  const { layout, workspace } = companionLayout(home, address);
  const other = companionLayout(home, "edit");
  const identity = "a".repeat(32);
  const bin = join(home, "stand-in");
  const calls = join(home, "calls");
  writeFileSync(
    bin,
    `#!/bin/sh
echo "$HERMES_HOME $HERMES_GATEWAY_LOCK_DIR $*" >> '${calls}'
echo "Hermes Agent v1.0.7"
echo "Install directory: ${home}"
`,
    { mode: 0o700 },
  );
  mkdirSync(join(home, GATEWAY_CLIENT_PATH, ".."), { recursive: true });
  writeFileSync(join(home, GATEWAY_CLIENT_PATH), "");
  mkdirSync(workspace, { recursive: true });
  mkdirSync(other.workspace, { recursive: true });
  writeFileSync(join(workspace, "draft"), "kept");
  writeFileSync(join(other.workspace, "draft"), "elsewhere");
  mkdirSync(join(layout.hermesHome, "plugins"), { recursive: true });
  mkdirSync(layout.hermesLocks);
  writeFileSync(join(layout.hermesHome, "install_id"), identity);
  writeFileSync(join(layout.hermesHome, "config.yaml"), "");
  for (const version of ["0.0.1", "0.0.2"]) {
    const root = installedRoot(layout, version);
    mkdirSync(join(root, "hermes-plugin"), { recursive: true });
    mkdirSync(join(root, "server"));
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "novogent", version }));
    writeFileSync(
      join(root, "server", "companion.mjs"),
      `
      import { existsSync } from "node:fs";
      const mode = process.argv[4];
      if (mode === "--idle") process.exitCode = existsSync("busy") ? 1 : 0;
      else if (mode === "--verify") process.exitCode = existsSync("fail-${version}") ? 1 : 0;
      else process.exitCode = 2;
    `,
    );
  }
  activate(layout, installedRoot(layout, "0.0.1"));
  saveCompanion(layout, {
    identity,
    address,
    bin,
    agentDir: home,
    origin: "https://company.example",
    company: "00000000-0000-4000-8000-000000000001",
    credential: "c".repeat(43),
  });
  const events: string[] = [];
  let running = true;
  let installed = true;
  const unexpected = () => Promise.reject(new Error("Unexpected service operation"));
  const services: Services = {
    manager: "systemd",
    render: () => {
      throw new Error("No service renderer expected");
    },
    install: async (service) => {
      assert.deepEqual(service.layout, layout);
      assert.equal(service.workingDirectory, workspace);
      assert.deepEqual(service.command, [
        layout.node,
        join(layout.current, "server", "companion.mjs"),
        home,
        address,
      ]);
      installed = true;
      events.push("install");
    },
    start: async (part, selected) => {
      assert.equal(part, "server");
      assert.deepEqual(selected, layout);
      running = true;
      events.push("start " + activeVersion(layout));
      markCompanionConnected(selected, identity);
    },
    stop: async (part, selected) => {
      assert.equal(part, "server");
      assert.deepEqual(selected, layout);
      running = false;
      events.push("stop");
    },
    uninstall: async (part, selected) => {
      assert.equal(part, "server");
      assert.deepEqual(selected, layout);
      installed = false;
      events.push("remove");
    },
    status: async () => ({ installed, running, detail: "fixture" }),
    logs: unexpected,
    recent: unexpected,
    restart: unexpected,
  };
  const options = { home, address, source: installedRoot(layout, "0.0.2") };
  return { ui, said, services, options, layout, workspace, other, events, calls, identity };
}

const posix = { skip: process.platform === "win32" };

test(
  "companion maintenance touches only its paired home and never updates Hermes",
  posix,
  async (t) => {
    const { ui, services, options, layout, workspace, other, events, calls } =
      await pairedMachine(t);
    assert.equal(await maintainCompanion(ui, { ...options, action: "repair" }, services), 0);
    assert.equal(
      realpathSync(join(layout.hermesHome, "plugins", "novogent")),
      realpathSync(join(layout.current, "hermes-plugin")),
    );
    assert.equal(await maintainCompanion(ui, { ...options, action: "update" }, services), 0);
    assert.equal(activeVersion(layout), "0.0.2");
    assert.equal(await maintainCompanion(ui, { ...options, action: "rollback" }, services), 0);
    assert.equal(activeVersion(layout), "0.0.1");
    assert.equal(await maintainCompanion(ui, { ...options, action: "uninstall" }, services), 0);
    assert.deepEqual(events, [
      "stop",
      "install",
      "start 0.0.1",
      "stop",
      "install",
      "start 0.0.2",
      "stop",
      "install",
      "start 0.0.1",
      "stop",
      "remove",
    ]);
    assert.ok(!existsSync(layout.current) && !existsSync(layout.versions));
    assert.ok(existsSync(join(layout.home, "companion.json")));
    assert.ok(!existsSync(layout.database) && !existsSync(layout.state));
    assert.equal(readFileSync(join(workspace, "draft"), "utf8"), "kept");
    assert.equal(readFileSync(join(other.workspace, "draft"), "utf8"), "elsewhere");
    for (const call of readFileSync(calls, "utf8").trim().split("\n")) {
      const prefix = `${layout.hermesHome} ${layout.hermesLocks} `;
      assert.ok(call.startsWith(prefix));
      assert.match(
        call.slice(prefix.length),
        /^(--version|plugins enable novogent|gateway stop --yes)$/,
      );
    }
  },
);

test(
  "shared updates, purge and an active turn stop before any service change",
  posix,
  async (t) => {
    const { ui, services, options, layout, workspace, events, calls } = await pairedMachine(t);
    assert.equal(
      await maintainCompanion(ui, { ...options, action: "update", withHermes: true }, services),
      1,
    );
    assert.equal(
      await maintainCompanion(ui, { ...options, action: "uninstall", purge: true }, services),
      1,
    );
    assert.ok(!existsSync(calls));
    writeFileSync(join(workspace, "busy"), "");
    assert.equal(await maintainCompanion(ui, { ...options, action: "update" }, services), 1);
    assert.equal(activeVersion(layout), "0.0.1");
    assert.deepEqual(events, []);
  },
);

test(
  "a failed plugin check restores the old companion and requires a fresh handshake",
  posix,
  async (t) => {
    const { ui, services, options, layout, workspace, events, identity } = await pairedMachine(t);
    markCompanionConnected(layout, identity);
    writeFileSync(join(workspace, "fail-0.0.2"), "");
    assert.equal(await maintainCompanion(ui, { ...options, action: "update" }, services), 1);
    assert.deepEqual(events, ["stop", "install", "start 0.0.1"]);
    assert.equal(activeVersion(layout), "0.0.1");
    assert.equal(readFileSync(join(workspace, "draft"), "utf8"), "kept");
    assert.ok(!existsSync(join(layout.home, ".maintenance")));
  },
);

test(
  "an interrupted switch restores the recorded package before accepting another action",
  posix,
  async (t) => {
    const { ui, services, options, layout, events, identity } = await pairedMachine(t);
    writeFileSync(
      join(layout.home, ".maintenance"),
      JSON.stringify({
        identity,
        folder: "0.0.1",
        installed: true,
        running: true,
      }),
    );
    activate(layout, options.source);
    assert.equal(await maintainCompanion(ui, { ...options, action: "uninstall" }, services), 1);
    assert.equal(activeVersion(layout), "0.0.1");
    assert.deepEqual(events, ["stop", "install", "start 0.0.1"]);
    assert.ok(!existsSync(join(layout.home, ".maintenance")));
  },
);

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
  const peer = join(home, "companions", "hermes-edit", "workspace");
  mkdirSync(peer, { recursive: true });
  writeFileSync(join(peer, "draft"), "kept");
  assert.equal(await uninstall(app.ui, home, true), 1);
  assert.equal(readInstallation(layout)?.version, "0.0.1");
  assert.equal(app.said.at(-1), app.ui.t("companion.protected"));
  assert.equal(await uninstall(app.ui, home, false), 0);
  assert.equal(readFileSync(join(peer, "draft"), "utf8"), "kept");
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
