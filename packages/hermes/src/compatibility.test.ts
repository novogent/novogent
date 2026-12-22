import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import {
  checkCompatibility,
  GATEWAY_CONTRACT_PATH,
  HERMES_CALLS,
  missingCalls,
} from "./compatibility";
import type { HermesHub } from "./hub";
import { GATEWAY_CLIENT_PATH } from "./install";

const listed: string[] = Object.values(HERMES_CALLS).flat();

test("every Hermes call written in this package is in the list a newer Hermes is checked against", () => {
  const pattern = (call: string) =>
    new RegExp(`^${call.replaceAll(".", "\\.").replaceAll("{}", "[^/]+")}$`);
  // A parameter on either side covers a fixed name on the other (`toolsets/stt/config`).
  const covers = (call: string) =>
    listed.some(
      (each) => pattern(each).test(call) || pattern(call).test(each.replaceAll("{}", "x")),
    );
  const unlisted: string[] = [];
  let found = 0;
  for (const name of readdirSync(import.meta.dirname)) {
    if (!name.endsWith(".ts") || name.endsWith(".test.ts")) continue;
    const source = readFileSync(join(import.meta.dirname, name), "utf8");
    const methods = source.matchAll(
      /\b(?:call|request)(?:<[^>]*>)?\(\s*"([a-z_]+(?:\.[a-z_]+)+)"/g,
    );
    const routes = source.matchAll(
      /\b(?:request|fetch)(?:<[^>]*>)?\(\s*"(GET|PUT|POST|DELETE|PATCH)",\s*["`](\/api\/[^"`]+)["`]/g,
    );
    const calls = [
      ...[...methods].map(([, method = ""]) => method),
      // The plugin's health answers for the routes Novogent's own plugin serves.
      ...[...routes]
        .filter(([, , path = ""]) => !path.startsWith("/api/plugins/"))
        .map(([, verb, path = ""]) => `${verb} ${path.replace(/\$\{[^}]*\}/g, "{}")}`),
    ];
    found += calls.length;
    for (const call of calls) if (!covers(call)) unlisted.push(`${name}: ${call}`);
  }
  assert.ok(found > 100, `the scan found only ${found} calls`);
  assert.deepEqual(unlisted, []);
});

test("a call the new Hermes dropped names the part of Novogent that needs it", async (t) => {
  assert.deepEqual(missingCalls(new Set(listed)), {});
  assert.deepEqual(missingCalls(new Set(listed.filter((call) => call !== "groups.send"))), {
    groups: ["groups.send"],
  });

  const agentDir = mkdtempSync(join(tmpdir(), "novogent-compatibility-"));
  t.after(() => rmSync(agentDir, { recursive: true, force: true }));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(agentDir, path)), { recursive: true });
    writeFileSync(join(agentDir, path), text);
  };
  const paths: Record<string, Record<string, unknown>> = {};
  for (const call of listed.filter((each) => each.includes(" ") && each !== "GET /api/files")) {
    const [verb = "", path = ""] = call.split(" ");
    (paths[path.replaceAll("{}", "{name}")] ??= {})[verb.toLowerCase()] = {};
  }
  const request = (
    _verb: string,
    path: string,
    options: { schema: { parse: (raw: unknown) => unknown } },
  ) =>
    Promise.resolve(
      options.schema.parse(
        path === "/openapi.json" ? { paths } : { ok: true, plugin: "novogent", version: "1.0.0" },
      ),
    );
  const hub = { install: { bin: "", agentDir }, api: { request } } as unknown as HermesHub;
  assert.deepEqual(await checkCompatibility(hub), { checked: false }, "no contract file to read");

  put(
    GATEWAY_CONTRACT_PATH,
    JSON.stringify({
      methods: listed.filter((call) => !call.includes(" ")).map((name) => ({ name })),
      "x-canonical-methods": [],
    }),
  );
  put(GATEWAY_CLIENT_PATH, "export class GatewayClient { request() {} }\n");
  assert.deepEqual(await checkCompatibility(hub), {
    checked: true,
    missing: { files: ["GET /api/files"] },
  });
});
