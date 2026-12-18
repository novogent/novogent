import assert from "node:assert/strict";
import { test } from "node:test";

import { auditOf } from "./health";

// The audit as `hermes security audit` prints it at Hermes 1.0.5 (hermes_cli/security_audit.py,
// `_render_human`), read from the action log the dashboard keeps across runs.

const earlier = [
  "=== security-audit started 2026-12-16 09:00:00 ===",
  "No known vulnerabilities found across 90 component(s).",
];

test("the last run's findings are read with their severity, source and fixes", () => {
  const audit = auditOf(
    [
      ...earlier,
      "",
      "=== security-audit started 2026-12-17 11:44:55 ===",
      "Found 2 known vulnerability finding(s) across 105 component(s):",
      "",
      "[venv]",
      "  CRITICAL  requests==2.0.0  GHSA-aaaa-bbbb-cccc",
      "           Requests leaks the proxy password",
      "           fixed in: 2.31.0, 2.32.0",
      "[plugin:notes]",
      "  MEDIUM    left-pad==1.0.0  PYSEC-2026-1",
      "",
    ],
    false,
    1,
  );
  assert.deepEqual(audit, {
    state: "done",
    at: new Date("2026-12-17T11:44:55").getTime(),
    components: 105,
    findings: [
      {
        severity: "critical",
        package: "requests",
        version: "2.0.0",
        id: "GHSA-aaaa-bbbb-cccc",
        source: "venv",
        summary: "Requests leaks the proxy password",
        fixedIn: ["2.31.0", "2.32.0"],
      },
      {
        severity: "moderate",
        package: "left-pad",
        version: "1.0.0",
        id: "PYSEC-2026-1",
        source: "plugin:notes",
        summary: null,
        fixedIn: [],
      },
    ],
  });
  assert.deepEqual(auditOf(earlier, false, 0), {
    state: "done",
    at: new Date("2026-12-16T09:00:00").getTime(),
    components: 90,
    findings: [],
  });
});

test("a failed run keeps Hermes's words, and no run reads as none", () => {
  const failed = [
    ...earlier,
    "=== security-audit started 2026-12-17 12:00:00 ===",
    "audit failed: OSV unreachable",
  ];
  assert.deepEqual(auditOf(failed, false, 2), {
    state: "failed",
    at: new Date("2026-12-17T12:00:00").getTime(),
    output: ["audit failed: OSV unreachable"],
  });
  assert.equal(auditOf(failed.slice(0, 3), true, null).state, "running");
  assert.deepEqual(auditOf([], false, null), { state: "never" });
});
