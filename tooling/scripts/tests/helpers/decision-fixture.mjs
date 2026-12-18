export const fixtureDecisions = [
  {
    skill: "ng-values",
    name: "001-values.md",
    title: "Values",
    status: "Accepted",
  },
  {
    skill: "ng-delivery",
    name: "002-delivery.md",
    title: "Delivery",
    status: "Proposed",
  },
];

/** A record that satisfies the decision checker's header and section contract. */
export function decisionRecord({ name, title, status }) {
  return `# ADR-${name.slice(0, 3)}: ${title}\n\n> Status: ${status}\n> Date: 2026-09-24\n> Basis: Fixture.\n> Evidence: Source review\n\n${[
    "Context",
    "Decision",
    "Alternatives and consequences",
    "Implementation and evidence",
    "Verification",
    "Revisit conditions",
  ]
    .map((section) => `## ${section}\n\nFixture text.\n`)
    .join("\n")}`;
}

export function decisionCatalog(decisions) {
  const rows = decisions
    .map(
      ({ skill, name, title, status }) =>
        `| [ADR-${name.slice(0, 3)}](skills/${skill}/decisions/${name}) | ${title} | ${status} | [${skill}](skills/${skill}/SKILL.md) |`,
    )
    .join("\n");
  return `# Agent procedures\n\n## Architecture decisions\n\n<!-- decision-catalog:start -->\n\n| ID | Decision | Status | Owner |\n| --- | --- | --- | --- |\n${rows}\n\n<!-- decision-catalog:end -->\n`;
}

/** Writes the catalog and one record per decision into a fixture repository. */
export function putDecisions(put, decisions = fixtureDecisions) {
  put(".agents/README.md", decisionCatalog(decisions));
  for (const decision of decisions)
    put(`.agents/skills/${decision.skill}/decisions/${decision.name}`, decisionRecord(decision));
}
