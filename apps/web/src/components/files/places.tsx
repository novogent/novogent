import type { Bot } from "@novogent/api/schemas/bots";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { orpc } from "@/utils/orpc";

import type { FilesSearch } from "./search";
import { botAbove, useCollator } from "./shared";

/** Which place the page shows: the whole folder, the newest files, or a Bot's own folder. */
export function placeOf(search: FilesSearch) {
  const path = search.path ?? "";
  const flat = Boolean(search.all || search.kind || search.when);
  return {
    home: path === "" && !flat,
    recent: path === "" && flat,
    inBot: botAbove(path),
  };
}

/** The Bots' folders in two parts: those listed, and those a person unfolds in a large company. */
export interface BotPlaces {
  /** The main Bot, the Bots that lead a team, then others by name: at least `LISTED` of them. */
  first: readonly Bot[];
  /** The other Bots of a large company, by name. */
  more: readonly Bot[];
}

/** The places column lists this many Bots' folders, or every team lead if there are more. */
const LISTED = 8;

/**
 * The Bots in the order a person looks for their folders: the company's main Bot, the Bots that
 * lead a team, then the others by name. A large company folds the rest under one row.
 */
export function useBotPlaces(bots: ReadonlyMap<string, Bot>): BotPlaces {
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const collator = useCollator();
  return useMemo(() => {
    const leads = new Set(
      (chart.data?.teams ?? []).flatMap((key) => (key.startsWith("bot:") ? [key.slice(4)] : [])),
    );
    const byName = [...bots.values()].sort((a, b) => collator.compare(a.name, b.name));
    const ahead = [
      ...byName.filter((bot) => bot.isDefault),
      ...byName.filter((bot) => !bot.isDefault && leads.has(bot.id)),
    ];
    const ranked = [...ahead, ...byName.filter((bot) => !ahead.includes(bot))];
    const listed = Math.max(ahead.length, LISTED);
    return { first: ranked.slice(0, listed), more: ranked.slice(listed) };
  }, [bots, chart.data, collator]);
}
