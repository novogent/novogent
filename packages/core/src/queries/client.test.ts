import assert from "node:assert/strict";
import { test } from "node:test";

import { ORPCError } from "@orpc/client";
import { MutationObserver, onlineManager, QueryObserver } from "@tanstack/react-query";

import { workspaceQueryClient } from "./client.ts";
import { followQueryFailures, type QueryFailure } from "./follow-failures.ts";

const unreachable = async (): Promise<string> => {
  throw new Error("no network");
};

test("offline, a page with nothing to show and a press both fail instead of waiting", async () => {
  onlineManager.setOnline(false);
  const queries = workspaceQueryClient();
  try {
    await assert.rejects(queries.fetchQuery({ queryKey: ["a"], queryFn: unreachable }));
    const press = new MutationObserver(queries, { mutationFn: unreachable });
    await assert.rejects(press.mutate());
  } finally {
    onlineManager.setOnline(true);
    queries.clear();
  }
});

test("what the server refuses is said at once instead of asked again", async () => {
  const queries = workspaceQueryClient();
  let asked = 0;
  const page = new QueryObserver(queries, {
    queryKey: ["a"],
    queryFn: async () => {
      asked += 1;
      throw new ORPCError("FORBIDDEN");
    },
  });
  const leave = page.subscribe(() => undefined);
  try {
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(asked, 1);
    assert.equal(page.getCurrentResult().isError, true);
  } finally {
    leave();
    queries.clear();
  }
});

test("offline, a page keeps what it shows and reads again once the network is back", async () => {
  const queries = workspaceQueryClient();
  let reads = 0;
  const queryFn = async () => ++reads;
  queries.setQueryData(["a"], 0);
  onlineManager.setOnline(false);
  queries.mount();
  const page = new QueryObserver(queries, { queryKey: ["a"], queryFn });
  const leave = page.subscribe(() => undefined);
  try {
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(reads, 0);
    onlineManager.setOnline(true);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(reads, 1);
  } finally {
    leave();
    queries.unmount();
    queries.clear();
  }
});

/** A page that has read "first", whose every later read ends in `failure` while there is one. */
async function readPage(queryKey: string[], queries = workspaceQueryClient()) {
  const read: { failure: Error | null } = { failure: null };
  queries.setDefaultOptions({
    queries: { ...queries.getDefaultOptions().queries, retry: () => false },
  });
  const page = new QueryObserver(queries, {
    queryKey,
    queryFn: async () => {
      if (read.failure) throw read.failure;
      return "first";
    },
    meta: { ownErrorState: true },
  });
  const leave = page.subscribe(() => undefined);
  await page.refetch();
  return { queries, page, read, leave };
}

test("what a page shows outlives a refresh that fails, but not a refusal", async () => {
  const { queries, page, read, leave } = await readPage(["a"]);
  try {
    read.failure = new Error("no answer");
    await page.refetch();
    assert.equal(page.getCurrentResult().isError, false);
    assert.equal(page.getCurrentResult().data, "first");
    assert.equal(page.getCurrentResult().isStale, true);
    read.failure = new ORPCError("FORBIDDEN");
    await page.refetch();
    assert.equal(page.getCurrentResult().isError, true);
  } finally {
    leave();
    queries.clear();
  }
});

test("refreshes that fail together are told once, and again after Try again", async () => {
  const one = await readPage(["a"]);
  const two = await readPage(["b"], one.queries);
  const told: QueryFailure[] = [];
  const stop = followQueryFailures(one.queries, (failure) => told.push(failure));
  try {
    one.read.failure = two.read.failure = new Error("no answer");
    await one.page.refetch();
    await two.page.refetch();
    await one.page.refetch();
    assert.deepEqual(
      told.map(({ what }) => what),
      ["refresh"],
    );
    told[0]?.retry();
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(told.length, 2);
    one.read.failure = two.read.failure = null;
    await one.page.refetch();
    await two.page.refetch();
    one.read.failure = new Error("no answer");
    await one.page.refetch();
    assert.equal(told.length, 3);
  } finally {
    stop();
    one.leave();
    two.leave();
    one.queries.clear();
  }
});
