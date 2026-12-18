import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import { HermesApiError } from "./api";
import { readCapabilities, readHealth } from "./novogent-plugin";

// The API host's answers as Hermes 0.23.4 gives them: the plugin's own JSON when it is enabled,
// 404 {"detail": "Plugin not found"} when it is not installed or not enabled for the profile.

/** A stand-in for the API host: `answer` is what Hermes sends for the path, parsed by the caller's schema. */
function host(answer: (path: string) => unknown) {
  const paths: string[] = [];
  return {
    paths,
    api: {
      request<T>(_method: string, path: string, request: { schema: z.ZodType<T> }): Promise<T> {
        paths.push(path);
        return Promise.resolve()
          .then(() => answer(path))
          .then((json) => request.schema.parse(json));
      },
    },
  };
}

const notFound = () => {
  throw new HermesApiError("Hermes API GET answered 404: Plugin not found", 404, {
    detail: "Plugin not found",
  });
};

test("an enabled plugin reports its version and the modules it serves", async () => {
  const { api, paths } = host((path) =>
    path.endsWith("/health")
      ? { ok: true, plugin: "novogent", version: "0.1.0" }
      : { plugin: "novogent", version: "0.1.0", modules: [] },
  );
  assert.deepEqual(await readHealth(api), { ok: true, plugin: "novogent", version: "0.1.0" });
  assert.deepEqual(await readCapabilities(api), {
    plugin: "novogent",
    version: "0.1.0",
    modules: [],
  });
  assert.deepEqual(paths, ["/api/plugins/novogent/health", "/api/plugins/novogent/capabilities"]);
});

test("a Hermes without the plugin enabled has no plugin and no plugin modules", async () => {
  const { api } = host(notFound);
  assert.equal(await readHealth(api), null);
  assert.equal(await readCapabilities(api), null);
});

test("a failing Hermes or an answer of another shape is an error, not a missing plugin", async () => {
  const failing = host(() => {
    throw new HermesApiError("Hermes API GET answered 500", 500);
  });
  await assert.rejects(readCapabilities(failing.api), HermesApiError);
  const other = host(() => ({ plugin: "someone-else", version: "1", modules: [] }));
  await assert.rejects(readCapabilities(other.api));
});
