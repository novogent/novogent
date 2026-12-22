import { randomUUID } from "node:crypto";
import { cpSync, lstatSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { replacementProofSchema, type ReplacementProof } from "../companion-config";
import type { Layout } from "../layout";
import type { HermesChoice } from "../state";
import { PARTS } from "./make";
import { activateLinks, openBackup, stageImport } from "./restore";
import { closeEndedSenders } from "./restored-senders";
import { directoryProofs, invalidBackup } from "./snapshot";
import { recoverSwitch, switchGeneration } from "./switch";

/** Only a fresh address can claim a lost machine. The company still requires an owner rotation. */
export async function restoreCompanion(input: {
  layout: Layout;
  workspace: string;
  choice: HermesChoice;
  file: string;
  key: string;
  company: string;
  installation: string;
}): Promise<ReplacementProof> {
  const { layout, workspace, choice, file, key, company, installation } = input;
  recoverSwitch(layout.home);
  const empty = () => {
    for (const dir of [layout.hermesHome, workspace]) {
      const info = lstatSync(dir, { throwIfNoEntry: false });
      if (info && (!info.isDirectory() || readdirSync(dir).length)) invalidBackup();
    }
  };
  empty();
  const opened = await openBackup(layout.home, file, key, installation);
  const { folder, manifest } = opened;
  const suffix = randomUUID();
  const changes = [layout.hermesHome, workspace].map((live) => ({
    live,
    staged: live + ".import-" + suffix,
    aside: live + ".empty-" + suffix,
  }));
  const [hermes, work] = changes;
  try {
    const archive = opened.machine;
    if (
      !archive ||
      manifest.primary?.id !== company ||
      !hermes ||
      !work ||
      choice.home !== layout.hermesHome ||
      !choice.version ||
      choice.version !== archive.data.request.home.version
    )
      return invalidBackup();
    const { source, workspace: from, links, request } = archive.data;
    const target = request.home;
    await stageImport(choice, join(folder, installation, PARTS.hermes), hermes.staged, [
      [source, hermes.live],
      [from, workspace],
    ]);
    // This machine is empty, so nobody can tell which outside senders and webhooks ended since.
    closeEndedSenders(hermes.staged, null);
    cpSync(archive.work, work.staged, {
      recursive: true,
      force: false,
      errorOnExist: true,
      verbatimSymlinks: true,
    });
    const proofs = await directoryProofs(hermes.staged, target, true);
    const proof = replacementProofSchema.parse({
      id: installation,
      bindings: target.bindings.map(({ profile, proof: previous, botId }) => ({
        profile,
        botId,
        previous,
        proof: proofs.get(profile),
      })),
    });
    empty();
    const pending = switchGeneration(layout.home, changes);
    try {
      await activateLinks(layout, hermes.live, links);
      await directoryProofs(hermes.live, { ...target, bindings: proof.bindings });
      pending.commit();
      return proof;
    } catch (error) {
      pending.rollback();
      throw error;
    }
  } finally {
    for (const { staged } of changes) rmSync(staged, { recursive: true, force: true });
    rmSync(folder, { recursive: true, force: true });
  }
}
