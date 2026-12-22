import { groups, kanban, profiles, routineHooks, type HermesHub } from "@novogent/hermes";

import { namedRecords, nameToTake } from "../bot-record";
import { profileNameFor } from "../schemas/bots";

/**
 * Whether something outside the profile already names it, which a Hermes rename leaves behind: a
 * webhook address someone may have handed out, an open card, or a seat in a group.
 */
async function namedOutside(hub: HermesHub, profile: string): Promise<boolean> {
  const [hooked, cards, rooms] = await Promise.all([
    routineHooks.hasHooks(hub, profile),
    kanban.listCards(hub.api),
    groups.listRooms(hub),
  ]);
  return (
    hooked ||
    cards.some((card) => card.assignee === profile && card.status !== "done") ||
    rooms.some((room) => room.members.some((member) => member.profile === profile))
  );
}

/**
 * Renames the profile of a Bot that named itself in chat, on whichever machine the Bot lives. The
 * Bot keeps its company ID and its chats. `start` has the last word right before Hermes is asked;
 * answers whether the profile moved.
 */
export async function takeProfileName(
  hub: HermesHub,
  profile: string,
  start: () => boolean,
): Promise<boolean> {
  const row = await profiles.readProfileRow(hub, profile);
  const name = row && nameToTake(row);
  if (!name || (await namedOutside(hub, profile))) return false;
  const taken = (await hub.discover()).profiles.map((each) => each.profile.name);
  const next = profileNameFor(name, taken);
  if (!start()) return false;
  await profiles.renameProfile(hub, profile, next);
  // The profile has its name now; a mark left behind asks for nothing, because the names match.
  await profiles.configureProfile(hub, next, { uiMeta: namedRecords }).catch(() => undefined);
  // A stored prompt still names the old folder.
  await profiles.refreshPromptsAfterSave(hub, next);
  return true;
}
