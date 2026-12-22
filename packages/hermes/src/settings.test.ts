import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import { HermesApiError } from "./api";
import {
  appliesWhen,
  readSettings,
  SettingRefused,
  valueProblem,
  writeSetting,
  type HermesSetting,
} from "./settings";

// The API host's answers in the shape Hermes 1.0.5 gives them for `/api/config/schema`,
// `/api/config/defaults` and `/api/config?profile=`: a flat schema of dotted keys, and nested
// values, one of whose YAML keys holds a dot itself.

const schema = {
  fields: {
    "compression.threshold": { type: "number", description: "Compression → Threshold" },
    "compression.threshold_tokens": { type: "string", description: "", category: "compression" },
    timezone: { type: "select", options: ["Europe/Istanbul", "UTC"], clearable: true },
    "monitoring.resource_attributes.service.name": { type: "string", category: "monitoring" },
    "lsp.exclude_roots": { type: "list", category: "lsp" },
  },
  category_order: ["general"],
};
const defaults = {
  compression: { threshold: 0.5, threshold_tokens: null },
  timezone: "",
  monitoring: { resource_attributes: { "service.name": "hermes" } },
  lsp: { exclude_roots: [] },
};

/** A stand-in for the API host that keeps the profile's config and records every write. */
function host(options: { refuse?: HermesApiError; ignoreWrites?: boolean } = {}) {
  let config: Record<string, unknown> = structuredClone(defaults);
  const writes: unknown[] = [];
  return {
    writes,
    api: {
      request<T>(
        method: string,
        path: string,
        request: { schema: z.ZodType<T>; profile?: string; body?: unknown },
      ): Promise<T> {
        return Promise.resolve().then(() => {
          if (path === "/api/config/schema") return request.schema.parse(schema);
          if (path === "/api/config/defaults") return request.schema.parse(defaults);
          if (method === "GET") return request.schema.parse(config);
          writes.push(request.body);
          if (options.refuse) throw options.refuse;
          if (!options.ignoreWrites) {
            const body = request.body as { config: Record<string, Record<string, unknown>> };
            config = {
              ...config,
              ...Object.fromEntries(
                Object.entries(body.config).map(([section, inner]) => [
                  section,
                  typeof inner === "object"
                    ? { ...(config[section] as Record<string, unknown>), ...inner }
                    : inner,
                ]),
              ),
            };
          }
          return request.schema.parse({ ok: true });
        });
      },
    },
  };
}

test("every setting comes with Hermes's type and the Bot's value, a dotted YAML key included", async () => {
  const settings = await readSettings(host().api, "ada");
  const byKey = new Map(settings.map((setting) => [setting.key, setting]));
  assert.equal(byKey.get("compression.threshold")?.value, 0.5);
  assert.equal(byKey.get("monitoring.resource_attributes.service.name")?.value, "hermes");
  assert.deepEqual(byKey.get("timezone")?.options, ["Europe/Istanbul", "UTC"]);
  assert.equal(byKey.get("timezone")?.category, "general");
  // An empty default leaves Hermes's `string` without a real type.
  assert.equal(byKey.get("compression.threshold_tokens")?.type, "any");
});

test("a value is checked against the type Hermes names for the setting", async () => {
  const byKey = new Map(
    (await readSettings(host().api, "ada")).map((setting) => [setting.key, setting]),
  );
  const setting = (key: string) => byKey.get(key) as HermesSetting;
  assert.equal(valueProblem(setting("compression.threshold"), 0.7), null);
  assert.equal(valueProblem(setting("compression.threshold"), "0.7"), "takes a number");
  assert.equal(valueProblem(setting("timezone"), "UTC"), null);
  assert.equal(valueProblem(setting("timezone"), ""), null);
  assert.match(valueProblem(setting("timezone"), "Mars/Olympus") ?? "", /"Europe\/Istanbul"/);
  assert.equal(valueProblem(setting("lsp.exclude_roots"), "/tmp"), "takes a list");
  assert.equal(valueProblem(setting("compression.threshold_tokens"), 64_000), null);
});

test("a write sends only the setting, nested along its YAML path, and returns both values", async () => {
  const { api, writes } = host();
  assert.deepEqual(await writeSetting(api, "ada", "compression.threshold", 0.7), {
    before: 0.5,
    after: 0.7,
    changed: true,
  });
  await writeSetting(api, "ada", "monitoring.resource_attributes.service.name", "novogent");
  assert.deepEqual(writes, [
    { config: { compression: { threshold: 0.7 } } },
    { config: { monitoring: { resource_attributes: { "service.name": "novogent" } } } },
  ]);
  assert.deepEqual(await writeSetting(api, "ada", "compression.threshold", 0.7), {
    before: 0.7,
    after: 0.7,
    changed: false,
  });
  assert.equal(writes.length, 2, "the value it already has is not written again");
});

test("Hermes's refusal and a locked setting it skips are refusals; a missing Bot is not", async () => {
  const refused = host({
    refuse: new HermesApiError("refused", 409, { detail: "Cannot save: managed by Homebrew" }),
  });
  await assert.rejects(
    writeSetting(refused.api, "ada", "compression.threshold", 0.7),
    (error: unknown) =>
      error instanceof SettingRefused && error.reason === "Cannot save: managed by Homebrew",
  );
  await assert.rejects(
    writeSetting(host({ ignoreWrites: true }).api, "ada", "compression.threshold", 0.7),
    (error: unknown) => error instanceof SettingRefused && /kept the value/.test(error.reason),
  );
  const gone = host({ refuse: new HermesApiError("no such profile", 404, { detail: "nope" }) });
  await assert.rejects(
    writeSetting(gone.api, "ghost", "compression.threshold", 0.7),
    (error: unknown) => error instanceof HermesApiError && error.status === 404,
  );
});

test("a setting takes effect when Hermes's guide says, and at the next session otherwise", () => {
  assert.equal(appliesWhen("compression.threshold"), "now");
  assert.equal(appliesWhen("streaming.enabled"), "messagingRestart");
  assert.equal(appliesWhen("compressionist"), "nextSession");
  assert.equal(appliesWhen("timezone"), "messagingRestart");
  assert.equal(appliesWhen("agent.max_turns"), "nextSession");
});
