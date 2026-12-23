import type {
  FixInput,
  Onboarding,
  OnboardingStep,
  ReadinessItem,
} from "@novogent/api/schemas/setup";

// How a client lays out `setup.readiness`: what still needs doing first, then what is ready, what
// is optional and what this installation does not have. An optional item that could not be read
// stays with the optional ones, so it never asks for attention it may not need.

export type ReadinessGroup = "todo" | "ready" | "optional" | "unsupported";

export const READINESS_GROUPS: readonly ReadinessGroup[] = [
  "todo",
  "ready",
  "optional",
  "unsupported",
];

export function readinessGroupOf(item: Pick<ReadinessItem, "state" | "optional">): ReadinessGroup {
  if (item.state === "unsupported") return "unsupported";
  if (item.state === "missing" || item.state === "attention") return "todo";
  if (item.optional) return "optional";
  return item.state === "unknown" ? "todo" : "ready";
}

/** The step the main Bot brings up next; null once every step is settled. */
export const nextOnboardingStep = ({ steps }: Onboarding): OnboardingStep | null =>
  steps.find(({ state }) => state === "open")?.id ?? null;

/** The items by group, each in the order the server listed them. */
export function readinessGroups(
  items: readonly ReadinessItem[],
): Record<ReadinessGroup, ReadinessItem[]> {
  const groups: Record<ReadinessGroup, ReadinessItem[]> = {
    todo: [],
    ready: [],
    optional: [],
    unsupported: [],
  };
  for (const item of items) groups[readinessGroupOf(item)].push(item);
  return groups;
}

/**
 * Who takes an item's first step: `none` when a Bot does it alone, otherwise the input only a person
 * gives; null for an item with nothing to do.
 */
export const firstInput = (item: Pick<ReadinessItem, "state" | "fixes">): FixInput | null =>
  item.state === "missing" || item.state === "attention" ? (item.fixes[0]?.input ?? null) : null;
