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
