import assert from "node:assert/strict";
import { test } from "node:test";

import { MutationObserver, onlineManager, QueryObserver } from "@tanstack/react-query";

import { workspaceQueryClient } from "./client.ts";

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
