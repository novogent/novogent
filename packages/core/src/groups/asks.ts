import { groupAsk, type Group } from "@novogent/api/schemas/groups";

import { askNeed, type RosterRow, type WaitingCard } from "../roster.ts";

/**
 * What Bots wait for in the reader's groups, as the cards their chats' own asks are. Whoever takes
 * part in a group reads every Bot in it, so one missing from `rows` is a roster still on its way.
 */
export const groupWaits = (groups: readonly Group[], rows: readonly RosterRow[]): WaitingCard[] =>
  groups.flatMap(({ id, name, at, approvals = [] }) =>
    approvals.flatMap((approval) => {
      const bot = rows.find((row) => row.id === approval.botId)?.bot;
      const ask = groupAsk(approval);
      return bot ? [{ bot, need: askNeed(ask), ask, group: { id, name, at } }] : [];
    }),
  );
