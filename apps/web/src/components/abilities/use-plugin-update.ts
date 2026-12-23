import type { PluginUpdate } from "@novogent/api/schemas/abilities";
import { useMutation, useQuery } from "@tanstack/react-query";

import { orpc } from "@/utils/orpc";

import { useRefreshWhenDone, whileRunning } from "./install-progress";

/** Runs a plugin update to its end; `results` is null until it has one, `failed` when it never did. */
export function usePluginUpdate(botId: string) {
  const start = useMutation(orpc.abilities.updatePlugins.mutationOptions());
  const job = start.data?.job;
  const progress = useQuery({
    ...orpc.abilities.pluginUpdateState.queryOptions({ input: { botId, job: job ?? "-" } }),
    enabled: job !== undefined,
    refetchInterval: whileRunning,
    meta: { ownErrorState: true },
  });
  const state = progress.data?.state;
  useRefreshWhenDone(state, [
    orpc.abilities.plugins.queryKey({ input: { botId } }),
    orpc.abilities.pluginUpdates.queryKey({ input: { botId } }),
    orpc.abilities.tools.queryKey({ input: { botId } }),
  ]);
  const failed = start.isError || state === "failed" || progress.isError;
  const results: PluginUpdate[] | null = state === "done" ? (progress.data?.results ?? null) : null;
  return {
    /** Updates one plugin, with the person's yes to what it answered before, or every one. */
    run: (choice: { name: string; accept?: "adds" | "caution" } | null) =>
      start.mutate({ botId, ...choice }),
    running: start.isPending || (job !== undefined && !failed && results === null),
    results,
    failed,
  };
}
