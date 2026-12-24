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

type BotPage =
  | "/bots/$botId/about"
  | "/bots/$botId/abilities"
  | "/bots/$botId/messaging"
  | "/bots/$botId/computer";

/** A page of the app, by its address and, for a Bot's page, the Bot. */
export type ReadinessPlace =
  | {
      to:
        | "/settings/models"
        | "/settings/memory"
        | "/settings/remote-access"
        | "/settings/backups"
        | "/settings/notifications"
        | "/settings/server"
        | "/company";
    }
  | { to: BotPage; params: { botId: string } };

/** Pages only an owner opens; a member reads these items without a way in. */
const OWNERS_PAGES = new Set<ReadinessItem["id"]>(["remoteAccess", "backups"]);

/** The page where an item is set up by hand: the first Bot it names, or the main Bot's. */
export function readinessPlace(
  item: ReadinessItem,
  main: string | null,
  owner: boolean,
): ReadinessPlace | null {
  if (!owner && OWNERS_PAGES.has(item.id)) return null;
  const bot = item.bots[0]?.id ?? main;
  const onBot = (to: BotPage): ReadinessPlace | null =>
    bot ? { to, params: { botId: bot } } : null;
  switch (item.id) {
    case "mainModel":
    case "voice":
      return { to: "/settings/models" };
    case "botModels":
      return item.bots[0] ? onBot("/bots/$botId/about") : { to: "/settings/models" };
    case "tools":
      return onBot("/bots/$botId/abilities");
    case "memory":
      return { to: "/settings/memory" };
    case "remoteAccess":
      return { to: "/settings/remote-access" };
    case "backups":
      return { to: "/settings/backups" };
    case "phone":
      return { to: "/settings/notifications" };
    case "company":
      return { to: "/company" };
    case "hermes":
      return { to: "/settings/server" };
    case "messaging":
      return onBot("/bots/$botId/messaging");
    case "computer":
      return item.state === "unsupported" ? null : onBot("/bots/$botId/computer");
  }
}
