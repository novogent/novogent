import type { StartsWhen } from "@novogent/api/schemas/routine-starts";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { startFields, startKey, type StartDraft } from "../index.ts";
import { useApi } from "./api.ts";

/** A form is still a moment before its start is tried out, so typing reads the app once. */
const SETTLE_MS = 900;
const FRESH_MS = 5 * 60_000;
/** Somebody told that an app is missing connects it and comes back to the form. */
const CONNECTED_MS = 15_000;

/** Whether the Bot is connected to the app a ready start reads; null while nobody knows. */
export function useReadyStarts(botId: string) {
  const { orpc } = useApi();
  const starts = useQuery({
    ...orpc.routines.starts.queryOptions({ input: { botId } }),
    staleTime: CONNECTED_MS,
    meta: { ownErrorState: true },
  });
  return {
    connected: (kind: StartDraft["kind"]): boolean | null => {
      if (kind !== "mail" && kind !== "calendar" && kind !== "row") return null;
      return starts.data?.starts.find((each) => each.kind === kind)?.connected ?? null;
    },
  };
}

/**
 * What the last week would have started with the form as it is, in a sentence and the newest titles;
 * null while there is nothing to try.
 */
export function useStartPreview(botId: string, draft: StartDraft, connected: boolean | null) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const startsWhen = connected === false ? null : (startFields(draft)?.startsWhen ?? null);
  // The condition is judged when something comes, so a change of it needs no new look.
  const wanted = startKey(startsWhen && { ...startsWhen, condition: undefined });
  const [asked, setAsked] = useState<{ key: string; startsWhen: StartsWhen } | null>(null);
  useEffect(() => {
    if (!startsWhen) return setAsked(null);
    const timer = setTimeout(() => setAsked({ key: wanted, startsWhen }), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [wanted]);
  const settled = asked !== null && asked.key === wanted;
  const look = useQuery({
    ...orpc.routines.previewStart.queryOptions({
      input: {
        botId,
        startsWhen: { ...(asked?.startsWhen ?? { kind: "mail" as const }), condition: undefined },
      },
    }),
    enabled: settled,
    staleTime: FRESH_MS,
    retry: false,
    meta: { ownErrorState: true },
  });
  if (!startsWhen) return null;
  if (!settled || look.isPending)
    return { state: "looking" as const, text: t("routines.starts.preview.looking"), titles: [] };
  const found = look.data;
  if (!found || found.trouble)
    return {
      state: "trouble" as const,
      text: t(
        found?.trouble === "signIn"
          ? "routines.starts.trouble.signIn"
          : "routines.starts.trouble.unreadable",
      ),
      titles: [],
    };
  return {
    state: "found" as const,
    text:
      found.count === null
        ? t("routines.starts.preview.readable")
        : found.count === 0
          ? t("routines.starts.preview.none")
          : t(found.more ? "routines.starts.preview.foundMore" : "routines.starts.preview.found", {
              count: found.count,
            }),
    titles: found.titles,
  };
}
