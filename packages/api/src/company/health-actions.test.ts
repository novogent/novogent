import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { maintenanceRisk, requireIndependent } from "./maintenance";
import { test } from "node:test";

import { BindingError } from "./bindings";
import { enrollmentFixture } from "./enrollment.fixtures";
import {
  diagnosticLines,
  executeHealth,
  healthAction,
  healthResult,
  type HealthAction,
} from "./health-actions";

test("maintenance compares the paired home's physical resources and fails closed offline", async (t) => {
  const { db, installations, connect, second, roster } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const home = await installations.attachRemote(connect());
  await roster();
  const root = await mkdtemp(join(tmpdir(), "maintenance-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = { db, installations, hermes: async () => first };
  for (const [index, hub] of [first, second].entries()) {
    const folder = join(root, String(index));
    await mkdir(folder);
    Object.assign(hub.install, {
      bin: join(folder, "bin"),
      agentDir: folder,
      lockDir: join(folder, "lock"),
      home: join(folder, "home"),
    });
    await writeFile(hub.install.bin, "");
    await mkdir(join(folder, "lock"));
    await mkdir(join(folder, "home"));
  }
  assert.deepEqual(await maintenanceRisk(source), []);
  await rm(second.install.bin);
  await link(first.install.bin, second.install.bin);
  const [shared] = await maintenanceRisk(source);
  assert.equal(shared?.unknown, false);
  assert.equal(shared?.bots.length, 1);
  await assert.rejects(requireIndependent(source), { code: "CONFLICT" });
  await installations.disconnect(home);
  assert.equal((await maintenanceRisk(source))[0]?.unknown, true);
  await assert.rejects(requireIndependent(source), { code: "CONFLICT" });
});

test("a log with a private key's line is dropped whole, and a long line that only starts like one is read at once", () => {
  assert.deepEqual(
    diagnosticLines(["starting", "x -----BEGIN OPENSSH PRIVATE KEY----- y", "abcd"]),
    ["[redacted]"],
  );
  const near = "-----a ".repeat(20_000);
  const from = performance.now();
  assert.deepEqual(diagnosticLines([near]), [near]);
  assert.ok(performance.now() - from < 500);
});

const log = { op: "serverLog", source: "agent", level: "all", search: "" } as const;

test("health requests cannot select a different profile or read the company service log", async (t) => {
  for (const action of [
    { ...log, profile: "other" },
    { ...log, source: "server" },
    { op: "configIssues", botId: "other" },
    { op: "leaveCodex", profile: "other" },
    { op: "fixProblem", id: "0".repeat(32), value: "other" },
    { op: "runSecurityAudit", home: "other" },
  ])
    assert.equal(healthAction.safeParse(action).success, false);
  assert.equal(
    healthResult.safeParse({
      op: "configIssues",
      value: { inCodex: false, issues: [], yaml: "private" },
    }).success,
    false,
  );

  const { second } = await enrollmentFixture(t);
  let calls = 0;
  second.api.request = async () => {
    calls++;
    throw new Error("No request expected");
  };
  await assert.rejects(executeHealth(second, "../other", log), BindingError);
  await assert.rejects(executeHealth(second, "ada", { op: "runSecurityAudit" }), BindingError);
  assert.equal(calls, 0);
});

test("the host removes credentials from diagnostics before returning any result", async (t) => {
  const { second } = await enrollmentFixture(t);
  const started = "=== security-audit started 2026-12-17 11:44:55 ===";
  let failure = true;
  second.api.request = async (method, path, input) => {
    assert.equal(method, "GET");
    switch (path) {
      case "/api/logs":
        return input.schema.parse({
          lines: ["available", "Authorization: Bearer placeholder", "OPENAI_API_KEY=placeholder"],
        });
      case "/api/config/issues":
        return input.schema.parse({
          issues: [
            {
              severity: "error",
              message: "Bad token: placeholder",
              hint: "https://example.test/?key=placeholder",
            },
          ],
        });
      case "/api/config/raw":
        return input.schema.parse({ yaml: "model:\n  api_key: placeholder" });
      case "/api/actions/security-audit/status":
        return input.schema.parse({
          exit_code: failure ? 2 : 1,
          lines: failure
            ? [started, "Failed", "password=placeholder"]
            : [
                started,
                "Found 1 known vulnerability finding(s) across 2 component(s).",
                "[https://example.test/?token=placeholder]",
                "  HIGH example==1.0 advisory",
                "           credentials: placeholder",
              ],
        });
      default:
        throw new Error("Unexpected health request");
    }
  };

  const run = (action: HealthAction) => executeHealth(second, "default", action);
  assert.deepEqual(await run(log), {
    op: "serverLog",
    value: ["available", "[redacted]", "[redacted]"],
  });
  const problems = await run({ op: "configIssues" });
  assert.ok(problems.op === "configIssues");
  assert.deepEqual(
    problems.value.issues.map(({ severity, message, hint, now }) => [severity, message, hint, now]),
    [["error", "[redacted]", "[redacted]", null]],
  );
  const failed = await run({ op: "securityAudit" });
  assert.ok(failed.op === "securityAudit" && failed.value.state === "failed");
  assert.deepEqual(failed.value.output, ["Failed", "[redacted]"]);
  failure = false;
  const report = await run({ op: "securityAudit" });
  assert.ok(report.op === "securityAudit" && report.value.state === "done");
  assert.equal(report.value.findings[0]?.package, "example");
  assert.doesNotMatch(JSON.stringify(report), /placeholder/);
  second.api.request = async () => {
    throw new Error("private dashboard error");
  };
  await assert.rejects(
    run(log),
    (error) =>
      error instanceof BindingError &&
      error.reason === "unreachable" &&
      !error.message.includes("private"),
  );
});
