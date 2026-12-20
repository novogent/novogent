import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const SKILL = ".agents/skills/novogent";

const decisions = [
  { area: "values", name: "001-values.md", title: "Values", status: "Accepted" },
  { area: "delivery", name: "002-delivery.md", title: "Delivery", status: "Proposed" },
];

/** A record that satisfies the decision checker's header and section contract. */
function decisionRecord({ name, title, status }) {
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

function catalog() {
  const rows = decisions
    .map(
      ({ area, name, title, status }) =>
        `| [ADR-${name.slice(0, 3)}](skills/novogent/decisions/${name}) | ${title} | ${status} | [${area}](skills/novogent/references/${area}.md) |`,
    )
    .join("\n");
  return `# Agent procedures\n\n## Architecture decisions\n\n<!-- decision-catalog:start -->\n\n| ID | Decision | Status | Area |\n| --- | --- | --- | --- |\n${rows}\n\n<!-- decision-catalog:end -->\n`;
}

const reference = ({ area, name, status }) =>
  `# Review ${area}\n\n## Scope\n\nRead the current caller.\n\n## Procedure\n\n1. Inspect the owner.\n\n## References\n\nFor a caller example, read [the example](${area}/example.md).\n\n## Failure handling\n\nKeep failed verification open.\n\n## Completion\n\nObserve the caller result.\n\n## Decisions\n\n- [ADR-${name.slice(0, 3)}](../decisions/${name}), ${status}.\n`;

const cases = (area) => [
  {
    id: `${area}-positive`,
    prompt: "Investigate the real scoped caller.",
    select: [area],
    reject: [],
    expected: ["Identify the caller and the failed state."],
  },
  {
    id: `${area}-negative`,
    prompt: "Only fix a README typo.",
    select: [],
    reject: [area],
    expected: ["Keep scope limited to the typo."],
  },
  {
    id: `${area}-failure`,
    prompt: "A retry lost its response. Plan recovery.",
    select: [area],
    reject: [],
    expected: ["Read the outcome before replay."],
  },
];

/** A repository with the Novogent skill of two references, each with a topic, a record and cases. */
export function skillFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "novogent-skill-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, content) => {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  const read = (path) => readFileSync(join(root, path), "utf8");
  const change = (path, transform) => put(path, transform(read(path)));
  put(".agents/README.md", catalog());
  put(
    `${SKILL}/SKILL.md`,
    `---\nname: novogent\ndescription: "Fixture procedures."\n---\n\n# Procedures\n\n| Work | Read |\n| --- | --- |\n${decisions
      .map(({ area }) => `| Reviewing ${area} | [${area}](references/${area}.md) |\n`)
      .join("")}`,
  );
  for (const decision of decisions) {
    const { area, name } = decision;
    put(`${SKILL}/decisions/${name}`, decisionRecord(decision));
    put(`${SKILL}/references/${area}.md`, reference(decision));
    put(
      `${SKILL}/references/${area}/example.md`,
      "# Caller example\n\nInspect the source caller and its failed result.\n",
    );
    put(`${SKILL}/evals/${area}.json`, JSON.stringify(cases(area)));
  }
  return { root, put, read, change };
}
