/**
 * What a Bot may read in a turn nobody stands behind: a hidden prompt, another program's message, a
 * routine or card with no person on record. Whoever wrote its words may be anyone, so it reads what
 * says nothing about people or their work: the Bot's own settings, and what Novogent itself offers.
 * A board, a goal, a report, a routine or a memory is not here, though the policy would answer for
 * the Bot itself, and a procedure is absent until someone finds that it belongs.
 */
export const UNASKED_READS: ReadonlySet<string> = new Set([
  "access.status",
  "healthCheck",
  "abilities.tools",
  "abilities.plugins",
  "abilities.skills",
  "abilities.skill",
  "abilities.skillFile",
  "connections.overview",
  "connections.summary",
  "botAdmin.get",
  "models.options",
  "company.botTools",
  "company.appearance",
  "company.policy",
  "capabilities.read",
  "templates.catalog",
  "templates.role",
  "templates.company",
  "templates.text",
  "templates.views",
  "setup.state",
  "bots.list",
]);
