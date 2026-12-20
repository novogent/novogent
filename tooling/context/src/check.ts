import { readPatterns } from "./index/catalog";
import { repoFileExists } from "./index/paths";
import type { ContextIndex } from "./index/types";
import { exemplarSnippet } from "./query/queries";
import { readMemories, pathLastChanged, reviewDue, type MemoryIssue } from "./memory/store";

/** Entries sharing one scope beyond this count belong in that scope's owner, not in memory. */
const SCOPE_DENSITY = 4;

export interface CheckResult {
  errors: string[];
  warnings: string[];
}

/**
 * Drift gate for the two hand-maintained inputs: pattern exemplars must still
 * resolve, and memory entries must be well-formed with live links. Review
 * signals are warnings, never errors, so `pnpm run ci` does not fail on the calendar or
 * on a linked file changing, since neither falsifies a fact by itself.
 * Decisions and references are read when the check runs, so a pattern may name
 * only records and references that exist at that moment.
 */
export const runCheck = (index: ContextIndex, options: { stale?: boolean } = {}): CheckResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  const { patterns, issues } = readPatterns();
  for (const issue of issues) errors.push(`patterns.yaml [${issue.id}]: ${issue.message}`);
  for (const pattern of patterns) {
    if (!pattern.exemplar.file) continue;
    const snippet = exemplarSnippet(index, pattern);
    if (snippet.missing)
      errors.push(
        `pattern ${pattern.id}: exemplar ${pattern.exemplar.file}${pattern.exemplar.symbol ? `#${pattern.exemplar.symbol}` : ""} — ${snippet.missing}`,
      );
    for (const decision of pattern.decisions) {
      const adr = index.adrs.find((candidate) => candidate.id === decision);
      if (!adr) errors.push(`pattern ${pattern.id}: unknown decision ${decision}`);
    }
    if (
      pattern.reference &&
      !index.references.some((reference) => reference.name === pattern.reference)
    ) {
      errors.push(`pattern ${pattern.id}: unknown reference ${pattern.reference}`);
    }
    for (const companion of pattern.companions) {
      for (const [, path] of companion.matchAll(
        /((?:apps|packages|tooling|scripts|docs)\/[A-Za-z0-9_./$-]+\.(?:tsx|ts|mjs|md|json))/g,
      )) {
        if (path && !repoFileExists(path))
          errors.push(`pattern ${pattern.id}: companion path missing ${path}`);
      }
    }
  }

  const memories = readMemories();
  const memoryIssue = (issue: MemoryIssue) => `${issue.file}: ${issue.message}`;
  for (const issue of memories.issues) errors.push(memoryIssue(issue));
  for (const entry of memories.entries) {
    for (const scope of entry.scope) {
      if (scope.startsWith("@")) {
        if (!index.units[scope]) errors.push(`${entry.file}: scope names unknown package ${scope}`);
        continue;
      }
      // The longest wildcard-free directory prefix must exist; a partial segment before `*` is cut back.
      const prefix = scope.split("*")[0] ?? scope;
      const base = scope.includes("*") ? prefix.slice(0, prefix.lastIndexOf("/")) : scope;
      if (base && !repoFileExists(base))
        errors.push(`${entry.file}: scope path does not exist ${base}`);
    }
    const age = reviewDue(entry);
    if (age !== undefined)
      warnings.push(
        `${entry.file}: verified ${age} days ago; confirm it (ctx verify ${entry.id}), move it to its owner (ctx promote ${entry.id} --to <path>) or remove it (ctx retire ${entry.id})`,
      );
    // Staleness follows the files a fact is grounded in; a broad scope changes daily and says nothing.
    if (options.stale) {
      for (const link of entry.links) {
        const changed = pathLastChanged(link);
        if (changed && changed > entry.verified) {
          warnings.push(
            `${entry.file}: ${link} changed ${changed}, after verified ${entry.verified}; re-verify (ctx verify ${entry.id})`,
          );
          break;
        }
      }
    }
  }

  const byScope = new Map<string, string[]>();
  for (const entry of memories.entries)
    for (const scope of entry.scope) byScope.set(scope, [...(byScope.get(scope) ?? []), entry.id]);
  for (const [scope, ids] of byScope)
    if (ids.length > SCOPE_DENSITY)
      warnings.push(
        `docs/memory: ${ids.length} entries share scope ${scope} (${ids.join(", ")}); consolidate them into that scope's owning reference or code`,
      );

  return { errors, warnings };
};
