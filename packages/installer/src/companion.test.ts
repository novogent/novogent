import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { companionService } from "./companion";
import {
  companionLayout,
  companionOrigin,
  pairedCompanion,
  saveCompanion,
} from "./companion-config";
import { layoutOf } from "./layout";
import { serviceName, servicesFor } from "./steps/service";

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
  const base = mkdtempSync(join(tmpdir(), "novogent-peer-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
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
  for (const platform of ["launchd", "systemd", "schtasks"] as const) {
    const services = servicesFor(platform);
    assert.ok(services);
    const definition = services.render(companionService(first.layout, base, "studio"));
    assert.ok(
      definition.includes("companion.mjs") &&
        !definition.includes(record.credential) &&
        !definition.includes(record.origin),
    );
  }
});
