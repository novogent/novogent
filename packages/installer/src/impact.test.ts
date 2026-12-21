import assert from "node:assert/strict";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { companionLayout, saveCompanion } from "./companion-config.ts";
import { sharedCompanions } from "./impact.ts";
import { layoutOf, type Layout } from "./layout.ts";
import { writeEnvFile, writeState } from "./state.ts";

function machine(t: TestContext) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "novogent-impact-")));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const company = layoutOf(home);
  const install = (layout: Layout) => {
    const bin = join(layout.home, "launcher");
    const agentDir = join(layout.home, "agent");
    mkdirSync(layout.hermesHome, { recursive: true });
    mkdirSync(layout.hermesLocks);
    mkdirSync(agentDir);
    writeFileSync(bin, "");
    return { bin, agentDir };
  };
  const primary = install(company);
  writeState(company, {
    schema: 1,
    version: "0.0.1",
    language: "en",
    port: 5831,
    workspace: join(home, "workspace"),
    hermes: {
      ...primary,
      mode: "separate",
      home: company.hermesHome,
      lockDir: company.hermesLocks,
      version: null,
    },
    node: { source: "system", folder: home, version: process.versions.node },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: "",
    updatedAt: "",
  });
  const pair = (address: string) => {
    const { layout } = companionLayout(home, address);
    const files = install(layout);
    saveCompanion(layout, {
      ...files,
      address,
      identity: "a".repeat(32),
      origin: "https://company.example",
      company: "00000000-0000-4000-8000-000000000001",
      credential: "c".repeat(43),
    });
    return { layout, ...files };
  };
  return { home, company, primary, pair };
}

test("only companions sharing a physical executable or source tree block maintenance", (t) => {
  const { home, primary, pair } = machine(t);
  assert.deepEqual(sharedCompanions(home), []);
  pair("separate");
  const first = pair("launcher");
  const second = pair("source");
  assert.deepEqual(sharedCompanions(home), []);
  rmSync(first.bin);
  linkSync(primary.bin, first.bin);
  rmSync(second.agentDir, { recursive: true });
  symlinkSync(primary.agentDir, second.agentDir, "junction");
  assert.deepEqual(sharedCompanions(home), ["launcher", "source"]);
});

test("shared locks, gateway processes and the server's saved settings count independently", (t) => {
  const { home, company, pair } = machine(t);
  const locks = pair("locks");
  const gateway = pair("gateway");
  const other = pair("env");
  const service = pair("service");
  mkdirSync(company.bin);
  mkdirSync(service.layout.bin);
  writeFileSync(company.node, "");
  linkSync(company.node, service.layout.node);
  rmSync(locks.layout.hermesLocks, { recursive: true });
  symlinkSync(company.hermesLocks, locks.layout.hermesLocks, "junction");
  for (const root of [company.hermesHome, gateway.layout.hermesHome])
    writeFileSync(join(root, "gateway_state.json"), JSON.stringify({ pid: process.pid }));
  writeEnvFile(company.env, { HERMES_BIN: other.bin });
  assert.deepEqual(sharedCompanions(home), ["env", "gateway", "locks", "service"]);
});

test("missing resources and unreadable installation records never prove independence", (t) => {
  const { home, pair } = machine(t);
  const broken = pair("broken");
  const invalid = pair("invalid");
  const absent = join(home, "absent");
  assert.deepEqual(sharedCompanions(absent), ["unknown"]);
  rmSync(broken.bin);
  assert.deepEqual(sharedCompanions(home), ["unknown"]);
  writeFileSync(broken.bin, "");
  writeFileSync(join(invalid.layout.home, "companion.json"), "{");
  assert.deepEqual(sharedCompanions(home), ["unknown"]);
});
