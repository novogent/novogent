import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { companionService } from "./companion";
import {
  companionLayout,
  companionOrigin,
  companionRequest,
  pairedCompanion,
  pendingReplacement,
  recordReplacement,
  saveCompanion,
} from "./companion-config";
import { layoutOf } from "./layout";
import { activate } from "./steps/app";
import { installPlugin } from "./steps/hermes";
import { serviceName, servicesFor } from "./steps/service";

function fixture(t: TestContext) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "novogent-peer-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return base;
}

const linkKind = process.platform === "win32" ? "junction" : "dir";

test("the companion accepts only an HTTPS origin or an explicit local server port", () => {
  for (const url of ["https://company.example", "http://127.0.0.1:5831"])
    assert.ok(companionOrigin.safeParse(url).success);
  for (const url of [
    "http://company.example",
    "https://company.example/api",
    "https://company.example?next",
    "https://other@company.example",
    "http://127.0.0.1",
  ])
    assert.ok(!companionOrigin.safeParse(url).success);
});

test("companions have independent services and keep credentials out of definitions", (t) => {
  const base = fixture(t);
  const home = layoutOf(base);
  const first = companionLayout(base, "studio");
  const other = companionLayout(base, "edit");
  assert.throws(() => companionLayout(base, "../studio"));
  assert.equal(
    new Set([home, first.layout, other.layout].map((layout) => serviceName("server", layout))).size,
    3,
  );
  assert.notEqual(first.layout.hermesHome, other.layout.hermesHome);
  assert.notEqual(first.layout.hermesLocks, other.layout.hermesLocks);
  assert.notEqual(first.workspace, other.workspace);
  assert.match(serviceName("server", first.layout), /^novogent-companion-[a-f0-9]{32}$/);
  const record = {
    company: randomUUID(),
    address: "studio",
    identity: "a".repeat(32),
    origin: "https://team.example",
    bin: "unused",
    agentDir: "unused",
    credential: randomBytes(32).toString("base64url"),
  };
  saveCompanion(first.layout, record);
  assert.ok(pairedCompanion(first.layout)?.credential === record.credential);
  if (process.platform !== "win32")
    assert.equal(statSync(join(first.layout.home, "companion.json")).mode & 0o777, 0o600);
  assert.throws(() => saveCompanion(first.layout, { ...record, company: randomUUID() }));
  assert.throws(() => saveCompanion(first.layout, { ...record, identity: "b".repeat(32) }));
  assert.throws(() => saveCompanion(other.layout, record));
  assert.throws(() => saveCompanion(home, record));
  const replacement = { ...record, credential: randomBytes(32).toString("base64url") };
  saveCompanion(first.layout, replacement);
  assert.ok(pairedCompanion(first.layout)?.credential === replacement.credential);
  for (const platform of ["launchd", "systemd", "schtasks"] as const) {
    const services = servicesFor(platform);
    assert.ok(services);
    const definition = services.render(companionService(first));
    assert.ok(definition.includes(first.layout.node));
    assert.ok(!definition.includes(other.layout.home));
    assert.ok(!definition.includes("--port") && !definition.includes(" serve "));
    assert.ok(!definition.includes("--log"));
    assert.ok(services.render(companionService(other)).includes(other.layout.node));
    if (platform !== "schtasks") assert.ok(definition.includes(first.workspace));
    assert.ok(
      definition.includes("companion.mjs") &&
        !definition.includes(record.credential) &&
        !definition.includes(replacement.credential) &&
        !definition.includes(record.origin),
    );
  }
});

test("a restored home requires its exact receipt until pairing succeeds", (t) => {
  const { layout, address } = companionLayout(fixture(t), "studio");
  const target = {
    address,
    origin: "https://team.example",
    company: randomUUID(),
    installation: randomUUID(),
  };
  const { installation: id, ...destination } = target;
  const config = {
    ...destination,
    bin: "unused",
    agentDir: "unused",
    credential: randomBytes(32).toString("base64url"),
  };
  const paired = { ...config, identity: randomBytes(16).toString("hex") };
  const binding = {
    botId: "b~" + randomBytes(16).toString("hex"),
    profile: "default",
    previous: "10:20:30",
    proof: "40:50:60",
  };
  const replacement = { id, bindings: [binding] };
  const request = { ...config, grant: randomBytes(32).toString("base64url"), replacement };
  assert.ok(companionRequest.safeParse(request).success);
  assert.ok(!companionRequest.safeParse({ ...request, replacement: { id, bindings: [] } }).success);
  assert.throws(() => saveCompanion(layout, paired, replacement));
  recordReplacement(layout, { ...target, replacement: null });
  assert.throws(() => saveCompanion(layout, paired));
  assert.throws(() =>
    recordReplacement(layout, { ...target, replacement: { ...replacement, id: randomUUID() } }),
  );
  recordReplacement(layout, { ...target, replacement });
  const receipt = join(layout.home, ".replacement");
  if (process.platform !== "win32") assert.equal(statSync(receipt).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(receipt, "utf8")), { ...target, replacement });
  assert.throws(() => saveCompanion(layout, paired));
  assert.throws(() => saveCompanion(layout, { ...paired, company: randomUUID() }, replacement));
  assert.throws(() =>
    saveCompanion(layout, { ...paired, origin: "https://other.example" }, replacement),
  );
  assert.throws(() =>
    saveCompanion(layout, paired, { id, bindings: [{ ...binding, proof: binding.previous }] }),
  );
  assert.equal(pairedCompanion(layout), null);
  assert.deepEqual(pendingReplacement(layout)?.replacement, replacement);
  saveCompanion(layout, paired, replacement);
  assert.equal(pendingReplacement(layout), null);
  assert.deepEqual(Object.keys(pairedCompanion(layout) ?? {}).sort(), Object.keys(paired).sort());
  assert.throws(() => recordReplacement(layout, { ...target, replacement: null }));
});

test("one physical companion has one service and cannot become a company or a nested companion", (t) => {
  const root = fixture(t);
  const base = join(root, "Team Studio");
  mkdirSync(base);
  const alias = join(root, "alias");
  symlinkSync(base, alias, linkKind);
  const first = companionLayout(base, "edit");
  const again = companionLayout(alias, "edit");
  assert.deepEqual(companionService(again), companionService(first));
  assert.equal(serviceName("server", again.layout), serviceName("server", first.layout));
  assert.throws(() => layoutOf(first.layout.home));
  assert.throws(() => companionLayout(again.workspace, "other"));
  for (const path of [first.workspace, first.layout.hermesHome, first.layout.hermesLocks, base]) {
    writeFileSync(layoutOf(base).env, `NOVOGENT_WORKSPACE=${path}\n`);
    assert.throws(() => companionLayout(base, "edit"), /overlaps/);
    assert.throws(() => companionLayout(base, "edit", "install"), /overlaps/);
  }
});

test("pairing and startup refuse folders redirected into another installation", (t) => {
  const base = fixture(t);
  const { layout, workspace } = companionLayout(base, "edit");
  const other = companionLayout(base, "studio");
  mkdirSync(other.workspace, { recursive: true });
  for (const path of [
    workspace,
    layout.hermesLocks,
    layout.hermesHome,
    join(layout.hermesHome, "plugins"),
    layout.versions,
    layout.current,
    layout.bin,
    layout.logs,
  ]) {
    mkdirSync(dirname(path), { recursive: true });
    symlinkSync(other.workspace, path, linkKind);
    for (const mode of ["install", "start"] as const)
      assert.throws(() => companionLayout(base, "edit", mode), /Invalid companion/);
    rmSync(path);
  }
});

test(
  "re-pairing replaces only the companion's plugin link and runs in its workspace",
  {
    skip: process.platform === "win32",
  },
  async (t) => {
    const base = fixture(t);
    const { layout, workspace } = companionLayout(base, "edit");
    const other = companionLayout(base, "studio");
    mkdirSync(other.workspace, { recursive: true });
    mkdirSync(workspace, { recursive: true });
    const version = join(layout.versions, "one");
    mkdirSync(join(version, "hermes-plugin"), { recursive: true });
    activate(layout, version);
    const link = join(layout.hermesHome, "plugins", "novogent");
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(other.workspace, link, linkKind);
    assert.throws(() => companionLayout(base, "edit"), /Invalid companion plugin/);
    const again = companionLayout(base, "edit", "install");
    const bin = join(layout.home, "stand-in");
    writeFileSync(bin, '#!/bin/sh\necho "$HERMES_HOME $HERMES_GATEWAY_LOCK_DIR $*" > result\n', {
      mode: 0o700,
    });
    const choice = {
      mode: "separate" as const,
      bin,
      home: again.layout.hermesHome,
      lockDir: again.layout.hermesLocks,
      agentDir: "unused",
      version: null,
    };
    const source = join(again.layout.current, "hermes-plugin");
    await installPlugin(choice, source, again.workspace);
    assert.equal(
      readFileSync(join(workspace, "result"), "utf8").trim(),
      `${layout.hermesHome} ${layout.hermesLocks} plugins enable novogent`,
    );
    assert.equal(realpathSync(link), realpathSync(source));
    assert.deepEqual(companionLayout(base, "edit"), again);
    await assert.rejects(
      installPlugin({ ...choice, mode: "existing" }, other.workspace),
      /reserved/,
    );
    assert.equal(realpathSync(link), realpathSync(source));
  },
);
