/**
 * Matches route-tree destinations to budget families. Every destination is
 * covered by exactly one family, and every family pattern matches a route, so
 * a new page cannot ship without a ceiling and a removed page leaves no budget
 * behind.
 */

import type { RouteFamily } from "./budgets.ts";

/** Whether a family pattern (`/exact` or `/prefix/*`) matches a destination. */
export function matchesPattern(pattern: string, destination: string): boolean {
  if (pattern.endsWith("/*")) return destination.startsWith(pattern.slice(0, -1));
  return pattern === destination;
}

export interface CoverageReport {
  /** Destinations no family covers. */
  readonly uncovered: readonly string[];
  /** Destinations more than one family covers, with the families. */
  readonly ambiguous: readonly {
    readonly destination: string;
    readonly families: readonly string[];
  }[];
  /** Family patterns that match no destination. */
  readonly unmatched: readonly { readonly family: string; readonly pattern: string }[];
}

export function checkCoverage(
  destinations: readonly string[],
  families: readonly RouteFamily[],
): CoverageReport {
  const uncovered: string[] = [];
  const ambiguous: { destination: string; families: string[] }[] = [];
  for (const destination of destinations) {
    const owners = families
      .filter((family) => family.routes.some((pattern) => matchesPattern(pattern, destination)))
      .map((family) => family.id);
    if (owners.length === 0) uncovered.push(destination);
    else if (owners.length > 1) ambiguous.push({ destination, families: owners });
  }
  const unmatched = families.flatMap((family) =>
    family.routes
      .filter(
        (pattern) => !destinations.some((destination) => matchesPattern(pattern, destination)),
      )
      .map((pattern) => ({ family: family.id, pattern })),
  );
  return { uncovered, ambiguous, unmatched };
}

/** One line per problem, naming the route and the budget file to edit. */
export function describeCoverage(surface: string, report: CoverageReport): string[] {
  const where = "tooling/e2e/src/perf/budgets.ts";
  return [
    ...report.uncovered.map(
      (destination) =>
        `${surface}: route ${destination} has no budget family; add it to a family's routes in ${where}`,
    ),
    ...report.ambiguous.map(
      ({ destination, families }) =>
        `${surface}: route ${destination} is covered by several families (${families.join(", ")}); keep it in one`,
    ),
    ...report.unmatched.map(
      ({ family, pattern }) =>
        `${surface}: family ${family} pattern ${pattern} matches no route in the route tree; remove or correct it in ${where}`,
    ),
  ];
}
