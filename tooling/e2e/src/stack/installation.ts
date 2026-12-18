import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * A scratch installation folder for the stack's server (`NOVOGENT_HOME`), as `novogent onboard
 * --no-service` leaves one: Settings, Remote access changes its files and nothing else, and with
 * no service the server never restarts itself.
 */
export function scratchInstallation(folder: string, port: number): string {
  mkdirSync(join(folder, "versions", "smoke"), { recursive: true });
  symlinkSync(join(folder, "versions", "smoke"), join(folder, "current"));
  const at = new Date().toISOString();
  writeFileSync(
    join(folder, "install.json"),
    JSON.stringify({
      schema: 1,
      version: "0.0.0",
      language: "en",
      port,
      workspace: join(folder, "workspace"),
      hermes: {
        mode: "separate",
        bin: "hermes",
        agentDir: join(folder, "hermes-agent"),
        home: join(folder, "hermes"),
        lockDir: join(folder, "hermes-locks"),
        version: null,
      },
      node: { source: "system", folder: join(folder, "node"), version: "0.0.0" },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: at,
      updatedAt: at,
    }),
    { mode: 0o600 },
  );
  writeFileSync(join(folder, "novogent.env"), `PORT=${port}\nHOST=127.0.0.1\n`, { mode: 0o600 });
  return folder;
}
