import { mkdirSync } from "node:fs";

import { waitForServer } from "./finish";
import { sharedHermesWarning } from "./impact";
import { restartServer } from "./listening";
import { installed } from "./manage";
import { settleHermes } from "./onboard";
import { writeHermesEnv } from "./server-env";
import { securePrivate, writeState, type HermesChoice, type InstallState } from "./state";
import { currentRoot } from "./steps/app";
import { readyHome, refreshGatewayService, reportGateway } from "./steps/hermes";
import { settleNode } from "./steps/node";
import { serverService, servicesFor } from "./steps/service";
import { Stop, type Ui } from "./ui";
import { sharesRuntime } from "./workspaces";

/** How a repair ended. */
export interface RepairResult {
  /** The server reaches the company's Hermes now. */
  reachable: boolean;
  /** The server must start afresh to reach Hermes, and it was not restarted here. */
  restart: boolean;
}

/**
 * `novogent repair`: finds this installation's Hermes again and puts back what the server needs to
 * reach it: a usable Hermes (Hermes's own update or installer when there is none), the Node
 * launcher, the Hermes home, Novogent's plugin, an existing gateway service brought up to date
 * with the installed Hermes, and the server's settings. Every step is one `onboard` runs and leaves
 * what is already right as it is; the company's data, address and Hermes home stay. With `restart`
 * the server restarts here when its settings changed, Hermes answers or it does not run; without it
 * (the server repairing itself) the result says whether it must.
 */
export async function repair(
  ui: Ui,
  home: string,
  options: { restart: boolean },
): Promise<RepairResult | null> {
  const { t } = ui;
  const found = installed(ui, home);
  if (!found) return null;
  const { layout, state } = found;
  ui.intro(t("repair.title"));
  try {
    if (!currentRoot(layout)) throw new Stop(t("repair.noVersion"));
    const warning = sharedHermesWarning(home, t);
    if (warning) throw new Stop(warning);
    const hermes = await settleHermes(
      ui,
      { hermesBin: state.hermes.bin, skipBrowser: true },
      sharesRuntime(home),
    );
    securePrivate(layout);
    const node = await settleNode(ui, layout, hermes.bin);
    const choice: HermesChoice = {
      ...state.hermes,
      bin: hermes.bin,
      agentDir: hermes.agentDir ?? state.hermes.agentDir,
      version: hermes.version,
    };
    if (choice.bin !== state.hermes.bin)
      ui.info(t("repair.moved", { from: state.hermes.bin, to: choice.bin }));

    mkdirSync(state.workspace, { recursive: true, mode: 0o700 });
    await readyHome(ui, choice, state.workspace, layout.current);

    // Novogent installs a gateway service only for the person's own home (see `onboard`); one it
    // finds there is brought up to date, and a home without one keeps it so.
    const services = servicesFor(state.service);
    let gatewayService = state.gatewayService;
    if (services && choice.mode === "existing") {
      const refreshed = await ui.task(
        t("repair.gateway"),
        () => refreshGatewayService(choice),
        (result) =>
          result === null
            ? t("repair.noGatewayService")
            : result.ok
              ? t("repair.gatewayStarted")
              : t("repair.gatewayFailed"),
      );
      if (refreshed && !refreshed.ok)
        ui.warn((refreshed.stderr || refreshed.stdout).trim().split("\n").slice(-3).join("\n"));
      gatewayService = refreshed !== null;
    }

    const next: InstallState = {
      ...state,
      hermes: choice,
      node,
      gatewayService,
      updatedAt: new Date().toISOString(),
    };
    writeState(layout, next);
    const changed = writeHermesEnv(layout, next);
    const reachable = await reportGateway(ui, choice);

    // A server that attached while Hermes was out keeps its failed connection, so it starts afresh
    // once Hermes answers; new settings need a start as well.
    let restart = changed || reachable;
    if (options.restart && services) {
      if (restart || !(await services.status("server", layout)).running) {
        await ui.task(
          t("service.starting"),
          () => restartServer(services, layout, serverService(layout)),
          () => t("service.started"),
        );
        const version = await ui.task(
          t("health.waiting"),
          () => waitForServer(layout, state.port),
          (answer) => (answer === null ? t("health.timeout") : t("health.up", { version: answer })),
        );
        if (version === null) ui.fail(t("health.failed"));
      }
      restart = false;
    }
    ui.outro(reachable ? t("repair.done") : t("repair.notDone"));
    return { reachable, restart };
  } catch (error) {
    if (error instanceof Stop) {
      ui.fail(error.message);
      ui.outro(t("repair.stopped"));
      return null;
    }
    throw error;
  }
}
