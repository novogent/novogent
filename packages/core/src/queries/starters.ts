import type { FirstWork } from "@novogent/api/schemas/setup";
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
const PLACES = ["first", "second", "third"] as const;
const READS = { mail: "email", calendar: "plan" } as const;

/** Three pieces of work that fit what the owner uses Novogent for, first one from what is connected. */
function workFor(
  { purpose, reads }: FirstWork,
  t: ReturnType<typeof useTranslation>["t"],
): ShownStarter[] {
  const work = PLACES.map((place): ShownStarter => {
    const key = `chat.firstWork.${purpose ?? "custom"}.${place}` as const;
    return { label: t(`${key}.label`), message: t(`${key}.message`), picture: "own" };
  });
  if (!reads) return work;
  const key = `chat.firstWork.reads.${reads}` as const;
  const read = { label: t(`${key}.label`), message: t(`${key}.message`), picture: READS[reads] };
  return [read, ...work.slice(0, 2)];
}

/**
 * The buttons that start a chat with the Bot: its own that work now, else the general ones, and jobs
 * to give a Bot that is still being set up. An owner whose setup still waits for a first piece of
 * work gets work for that instead (`firstWork`). None until the Bot's own are known, so they never
 * swap under a finger.
 */
export function useStarters(
  botId: string,
  { settingUp, enabled }: { settingUp: boolean; enabled: boolean },
): { starters: ShownStarter[]; firstWork: boolean } {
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
  const shown = (starters: ShownStarter[], firstWork = false) => ({ starters, firstWork });
  if (settingUp)
    return shown(
      JOBS.map((picture) => {
        const text = t(`chat.setup.starters.${picture}`);
        return { label: text, message: text, picture };
      }),
    );
  if (read.isPending) return shown([]);
  if (read.data?.firstWork) return shown(workFor(read.data.firstWork, t), true);
  const own = read.data?.starters ?? [];
  if (own.length > 0)
    return shown(own.map(({ label, message }) => ({ label, message, picture: "own" })));
  return shown(
    GENERAL.map((picture) => {
      const text = t(`chat.starters.${picture}`);
      return { label: text, message: text, picture };
    }),
  );
}
