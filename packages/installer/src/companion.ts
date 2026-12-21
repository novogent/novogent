import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

import { z } from "zod";

import {
  companionKey,
  companionLayout,
  companionName,
  companionOrigin,
  pairedCompanion,
} from "./companion-config";
import type { Layout } from "./layout";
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

export function companionService(layout: Layout, base: string, address: string): ServiceSpec {
  return {
    part: "server",
    command: [layout.node, join(layout.current, "server", "companion.mjs"), base, address],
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
  const base = resolve(flags.home);
  const { layout, workspace } = companionLayout(base, address);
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
  mkdirSync(layout.home, { recursive: true, mode: 0o700 });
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
  if (!existing) {
    activate(layout, installed);
    await readyHome(ui, choice, workspace, layout.current);
  }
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
      { input: JSON.stringify(request), timeoutMs: 90_000 },
    );
    return paired.ok;
  });
  if (!result) throw new Stop(t("companion.failed"));
  if (existing) activate(layout, installed);
  await services.install(companionService(layout, base, address));
  await services.restart("server", layout);
  ui.outro(t("companion.done"));
  return 0;
}
