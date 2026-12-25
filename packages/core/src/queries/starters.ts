import type { Starter } from "@novogent/api/schemas/starters";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";

/** What a starter is about, for the picture beside it; `own` for one the Bot brings. */
export type StarterPicture = "own" | "plan" | "explain" | "write" | "news" | "email" | "week";

export interface ShownStarter extends Pick<Starter, "label" | "message"> {
  picture: StarterPicture;
}

const GENERAL = ["plan", "explain", "write"] as const;
const JOBS = ["news", "email", "week"] as const;

/**
 * The buttons that start a chat with the Bot: its own that work now, else the general ones, and jobs
 * to give a Bot that is still being set up. None until the Bot's own are known, so they never swap
 * under a finger.
 */
export function useStarters(
  botId: string,
  { settingUp, enabled }: { settingUp: boolean; enabled: boolean },
): ShownStarter[] {
  const { t } = useTranslation();
  const language = useLanguage();
  const { orpc } = useApi();
  const read = useQuery({
    ...orpc.bots.starters.queryOptions({ input: { botId, language } }),
    enabled: enabled && !settingUp,
    staleTime: 60_000,
    retry: 1,
    meta: { ownErrorState: true },
  });
  if (settingUp)
    return JOBS.map((picture) => {
      const text = t(`chat.setup.starters.${picture}`);
      return { label: text, message: text, picture };
    });
  if (read.isPending) return [];
  const own = read.data?.starters ?? [];
  if (own.length > 0)
    return own.map(({ label, message }) => ({ label, message, picture: "own" as const }));
  return GENERAL.map((picture) => {
    const text = t(`chat.starters.${picture}`);
    return { label: text, message: text, picture };
  });
}
