import type { LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useLocalSetup } from "../index.ts";
import { useApi } from "./api.ts";

// What the page of local models and the welcome's card both need; neither app reads it itself.

/** How often a screen rereads Hermes while a job moves; settled, it reads on focus only. */
const MOVING_MS = 1000;

/** Whether a download or the engine moves now. */
export const moving = (overview: LocalModelsOverview | undefined) =>
  overview?.jobs.some((job) => job.status === "running") ?? false;

const REFUSED = {
  MODEL_UNKNOWN: "localModels.refused.unknown",
  MODEL_TOO_BIG: "localModels.refused.tooBig",
  HERMES_MANAGED: "localModels.refused.managed",
} as const;

const isRefused = (code: string): code is keyof typeof REFUSED => Object.hasOwn(REFUSED, code);

/** The words for a refused change, by the code it came with. */
export const refusedKey = (code: string | null) =>
  code !== null && isRefused(code) ? REFUSED[code] : "localModels.refused.other";

/** One computer's local models, followed while a job moves, with the setup of a new one. */
export function useLocalOverview(home: string) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.localModels.overview.queryOptions({ input: { home } }),
    meta: { ownErrorState: true },
    refetchInterval: ({ state }) => (moving(state.data) ? MOVING_MS : false),
  });
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.localModels.key({ input: { home } }) });
  }, [queryClient, orpc, home]);
  return { overview, refresh, setup: useLocalSetup(client, home, overview.data, refresh) };
}
