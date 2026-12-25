import type { HermesHomeReport, HermesReport } from "./detect/hermes";
import type { SystemReport } from "./detect/system";
import type { Translate } from "./strings";

const mark = (ok: boolean) => (ok ? "✓" : "✗");

export function systemLines(t: Translate, system: SystemReport): string[] {
  const lines = [
    t("report.os", { name: system.osName, arch: system.arch }),
    t("report.memory", {
      total: (system.memoryMb.total / 1024).toFixed(1),
      free: (system.memoryMb.free / 1024).toFixed(1),
    }),
  ];
  if (system.diskFreeMb !== null)
    lines.push(t("report.disk", { free: (system.diskFreeMb / 1024).toFixed(1) }));
  lines.push(
    system.service.manager === "none"
      ? t("report.serviceNone")
      : t("report.service", { manager: system.service.manager }),
  );
  if (system.service.linger === false) lines.push(`! ${t("report.linger", { user: system.user })}`);
  if (system.container) lines.push(`! ${t("report.container")}`);
  if (system.root) lines.push(`! ${t("report.root")}`);
  const tools = Object.entries(system.tools)
    .filter(([, path]) => path)
    .map(([name]) => name);
  lines.push(t("report.tools", { tools: tools.join(", ") || "-" }));
  return lines;
}

export function hermesLines(t: Translate, hermes: HermesReport): string[] {
  if (hermes.candidates.length === 0)
    return [
      `✗ ${t("report.hermesNone")}`,
      ...(hermes.wsl ? [t("report.hermesWsl", { path: hermes.wsl })] : []),
    ];
  const lines: string[] = [];
  for (const candidate of hermes.candidates) {
    const usable = candidate.compatible && candidate.gatewayClient;
    lines.push(
      `${mark(usable)} ${candidate.bin}` +
        (candidate.version
          ? `  v${candidate.version}${candidate.channel ? ` (${candidate.channel})` : ""}`
          : `  ${t("report.hermesBroken", { error: candidate.error ?? "" })}`),
    );
    if (candidate.method || candidate.agentDir)
      lines.push(
        `    ${t("report.hermesMethod", { method: candidate.method ?? "?", dir: candidate.agentDir ?? "?" })}`,
      );
    if (candidate.version && !candidate.compatible)
      lines.push(`    ! ${t("report.hermesOld", { min: hermes.minVersion })}`);
    if (candidate.version && !candidate.gatewayClient)
      lines.push(`    ! ${t("report.hermesNoClient")}`);
  }
  if (hermes.desktopApp) lines.push(t("report.hermesDesktop", { path: hermes.desktopApp }));
  if (hermes.container) lines.push(t("report.hermesContainer", { name: hermes.container }));
  return lines;
}

export function homeLines(t: Translate, home: HermesHomeReport): string[] {
  if (!home.exists) return [t("report.homeMissing", { path: home.path })];
  const lines = [
    t("report.home", { path: home.path }),
    `    ${t("report.homeProfiles", { count: home.profiles.length, names: home.profiles.join(", ") || "-" })}`,
    `    ${
      home.model.name
        ? t("report.homeModel", { provider: home.model.provider ?? "?", model: home.model.name })
        : t("report.homeNoModel")
    }`,
    `    ${
      home.gateway.alive
        ? t("report.homeGatewayUp", { version: home.gateway.version ?? "?" })
        : t("report.homeGatewayDown")
    }`,
  ];
  if (home.novogentPlugin.linked)
    lines.push(
      `    ${t(home.novogentPlugin.enabled ? "report.homePluginOn" : "report.homePluginOff", {
        target: home.novogentPlugin.target ?? "?",
      })}`,
    );
  if (home.botMode) lines.push(`    ${t("report.homeBotMode")}`);
  return lines;
}
