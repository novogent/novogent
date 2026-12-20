import type { Database } from "@novogent/db";
import { checkpoints, company, novogentPlugin, type HermesHub } from "@novogent/hermes";

import { joinMemory } from "../memory/setup";
import { readPolicy } from "./policy";

/**
 * Puts a Bot under the company: Novogent's Hermes plugin in its profile, so its sessions carry the
 * operating policy and the company tools, the policy's approval mode in its Hermes setting, the
 * company's know-how among its skills, and Novogent's memory provider while memory is on.
 * Returns whether the plugin is on; a Bot without it still works, outside the company layer.
 */
export async function joinCompany(db: Database, hub: HermesHub, id: string): Promise<boolean> {
  const on = await novogentPlugin
    .requireInstalled(hub)
    .then(() => novogentPlugin.enable(hub, id))
    .then(
      () => true,
      () => false,
    );
  await followPolicy(db, hub, id);
  return on;
}

/**
 * Brings one Bot's Hermes settings in line with the company: the policy's approval mode and file
 * snapshots, the company's know-how among its skills, Novogent's guide in every conversation, a list
 * of skills wide enough to say when to use each, no prompt suggestions, and Novogent's memory
 * provider while memory is on.
 */
export async function followPolicy(db: Database, hub: HermesHub, id: string): Promise<void> {
  const { policy } = await readPolicy(db);
  await company.setApprovalMode(hub.api, id, policy.approvalMode).catch(() => undefined);
  await checkpoints.setFileSnapshots(hub.api, id, policy.fileSnapshots).catch(() => undefined);
  await company.joinCompanySkills(hub, id, policy.reviewBot).catch(() => undefined);
  await company.noPromptSuggestions(hub.api, id).catch(() => undefined);
  await company.widenSkillIndex(hub, id).catch(() => undefined);
  await company.keepGuide(hub, id).catch(() => undefined);
  await joinMemory(db, hub, id);
}
