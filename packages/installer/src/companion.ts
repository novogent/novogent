import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { BackupError } from "./backup/errors";
import { holdRunning } from "./backup/running";
import {
  companionKey,
  companionLayout,
  companionName,
  companionOrigin,
  pairedCompanion,
} from "./companion-config";
import { checkSystem, chooseHome, settleHermes } from "./onboard";
import { run } from "./run";
import { activate, installVersion } from "./steps/app";
import { readyHome } from "./steps/hermes";
import { nodeIn, settleNode } from "./steps/node";
import { servicesFor, type ServiceSpec } from "./steps/service";
import { Stop, type Ui } from "./ui";

interface CompanionFlags {
  home: string;
  source: string;
  address?: string;
  origin?: string;
  hermesBin?: string;
  readCode?: () => string;
}

const codeParts = z.tuple([z.uuid(), companionKey]);

export type Companion = ReturnType<typeof companionLayout>;

export function companionService({ layout, workspace, base, address }: Companion): ServiceSpec {
  return {
    part: "server",
    command: [layout.node, join(layout.current, "server", "companion.mjs"), base, address],
    workingDirectory: workspace,
    layout,
  };
}

/** A companion has its own Hermes, workspace, locks and supervisor. It never sets up a company. */
export async function pairCompanion(ui: Ui, flags: CompanionFlags): Promise<number> {
  const { t } = ui;
  ui.intro(t("companion.title"));
  const originOf = (value: string) => value.trim().replace(/\/$/, "");
  const origin = originOf(
    flags.origin ??
      (await ui.text(t("companion.origin"), {
        validate: (value) =>
          companionOrigin.safeParse(originOf(value)).success
            ? undefined
            : t("companion.invalidOrigin"),
      })),
  );
  if (!companionOrigin.safeParse(origin).success) throw new Stop(t("companion.invalidOrigin"));
  const address =
    flags.address ??
    (await ui.text(t("companion.name"), {
      validate: (value) =>
        companionName.safeParse(value).success ? undefined : t("companion.invalidName"),
    }));
  if (!companionName.safeParse(address).success) throw new Stop(t("companion.invalidName"));
  const companion = companionLayout(flags.home, address, "install");
  mkdirSync(companion.layout.home, { recursive: true, mode: 0o700 });
  return withCompanionLock(ui, companion, () => installCompanion(ui, flags, origin, companion));
}

/** Pairing and maintenance replace the same links and service for this home. */
export async function withCompanionLock(ui: Ui, companion: Companion, work: () => Promise<number>) {
  let release: () => void;
  try {
    release = holdRunning(join(companion.layout.home, ".pairing"));
  } catch (error) {
    if (error instanceof BackupError && error.problem === "busy")
      throw new Stop(ui.t("companion.busy"));
    throw error;
  }
  try {
    return await work();
  } finally {
    release();
  }
}

async function installCompanion(
  ui: Ui,
  flags: CompanionFlags,
  origin: string,
  companion: Companion,
) {
  const { t } = ui;
  const { layout, workspace, base, address } = companion;
  if (existsSync(join(layout.home, ".maintenance"))) throw new Stop(t("companion.recoveryFailed"));
  const existing = pairedCompanion(layout);
  const ask = async () => {
    const split = (value: string) => codeParts.safeParse(value.trim().split("."));
    const code = flags.readCode
      ? flags.readCode()
      : await ui.secret(t("companion.secret"), (value) =>
          split(value).success ? undefined : t("companion.code"),
        );
    const parts = split(code);
    if (!parts.success) throw new Stop(t("companion.code"));
    const [company, grant] = parts.data;
    if (existing && existing.company !== company) throw new Stop(t("companion.foreign"));
    return { company, grant };
  };
  const renewing = existing ? await ask() : null;
  const system = await checkSystem(ui);
  const services = servicesFor(system.service.manager);
  if (!services) throw new Stop(t("companion.unavailable"));
  mkdirSync(workspace, { recursive: true, mode: 0o700 });
  const hermes = await settleHermes(ui, {
    hermes: "separate",
    hermesBin: flags.hermesBin ?? existing?.bin,
    skipBrowser: false,
  });
  const choice = await chooseHome(ui, { hermes: "separate" }, layout, hermes, undefined);
  const node = await settleNode(ui, layout, hermes.bin);
  const installed = await ui.task(t("app.installing"), () =>
    installVersion(layout, flags.source, node),
  );
  const keepCurrent = existing && existsSync(layout.current);
  if (!keepCurrent) activate(layout, installed);
  await readyHome(ui, choice, workspace, layout.current);
  const code = renewing ?? (await ask());
  const result = await ui.task(t("companion.pairing"), async () => {
    const request = {
      ...code,
      address,
      origin,
      bin: choice.bin,
      agentDir: choice.agentDir,
      credential: randomBytes(32).toString("base64url"),
    };
    const paired = await run(
      nodeIn(node.folder),
      [join(installed, "server", "companion.mjs"), base, address, "--pair"],
      { input: JSON.stringify(request), cwd: workspace, timeoutMs: 90_000 },
    );
    return paired.ok;
  });
  if (!result) throw new Stop(t("companion.failed"));
  if (keepCurrent) activate(layout, installed);
  await services.install(companionService(companion));
  await services.restart("server", layout);
  ui.outro(t("companion.done"));
  return 0;
}
