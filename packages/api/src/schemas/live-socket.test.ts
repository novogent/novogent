import assert from "node:assert/strict";
import { test } from "node:test";

import { traverseContractProcedures } from "@orpc/server";

import { appRouter } from "../routers/index";
import { LIVE_STREAMS } from "./live-socket.ts";

/** The API's streams by dotted path: an event iterator is the one schema of oRPC's own vendor. */
function streamsOf(): Set<string> {
  const found = new Set<string>();
  traverseContractProcedures({ router: appRouter, path: [] }, ({ contract, path }) => {
    if (contract["~orpc"].outputSchema?.["~standard"].vendor === "orpc") found.add(path.join("."));
  });
  return found;
}

test("every procedure the live socket carries is a stream of the API", () => {
  const streams = streamsOf();
  assert.ok(streams.has("backups.run"), "a progress stream is found as a stream");
  for (const path of LIVE_STREAMS) assert.ok(streams.has(path), `${path} is not a stream`);
});
