import type { AccessState } from "@novogent/api/schemas/bot-access";

/** Whether the Bot `from` may write to the Bot `to`. */
export const linked = (state: AccessState, from: string, to: string) =>
  state.links.some((link) => link.from === from && link.to === to);

export type LinkDirection = "sends" | "receives" | "both";

/** How the Bot `botId` is linked to `picked`: it may write to it, hear from it, or both. */
export function linkDirection(
  state: AccessState | undefined,
  picked: string,
  botId: string,
): LinkDirection | null {
  if (!state || picked === botId) return null;
  const receives = linked(state, picked, botId);
  if (linked(state, botId, picked)) return receives ? "both" : "sends";
  return receives ? "receives" : null;
}

/** A member of the organization chart, as far as a team needs it. */
interface Lined {
  key: string;
  kind: "person" | "bot";
  ref: string;
  reportsTo: string | null;
}

/**
 * A Bot's teams in the organization chart: its `lead`, whom it reports to, with the `peers` who
 * report to the same lead, and the `members` who report to the Bot, whose team it leads. A company
 * has as many teams as it has leads.
 */
export function teamOf<M extends Lined>(
  members: readonly M[],
  botId: string,
): { lead: M | null; peers: M[]; members: M[] } {
  const self = members.find((member) => member.kind === "bot" && member.ref === botId);
  if (!self) return { lead: null, peers: [], members: [] };
  const lead = self.reportsTo
    ? (members.find((member) => member.key === self.reportsTo) ?? null)
    : null;
  return {
    lead,
    peers: lead
      ? members.filter((member) => member.reportsTo === lead.key && member.key !== self.key)
      : [],
    members: members.filter((member) => member.reportsTo === self.key),
  };
}
