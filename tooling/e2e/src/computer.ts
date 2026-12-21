import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

import { createBot, rpc, type StateCookie } from "./account.ts";
import { devHermesHome, devHermesLocks } from "./paths.ts";
import type { StackUrls } from "./stack/stack.ts";

const run = promisify(execFile);
const env = { ...process.env, HERMES_HOME: devHermesHome, HERMES_GATEWAY_LOCK_DIR: devHermesLocks };

// A stopped X server leaves the sandbox running. Its bind mounts prevent Hermes removing the
// fixture on Docker Desktop. Match the private workspace as well as the profile label.
async function removeSandbox(profile: string) {
  const docker = async (...args: string[]) =>
    (
      await run("docker", ["container", ...args], { encoding: "utf8", timeout: 60_000 })
    ).stdout.trim();
  const ids = await docker(
    "ls",
    "--all",
    "--quiet",
    "--no-trunc",
    "--filter",
    "label=hermes-agent=1",
    "--filter",
    `label=hermes-profile=${profile}`,
  );
  const root = join(devHermesHome, "profiles", profile, "sandboxes", "docker");
  for (const id of ids.split("\n").filter(Boolean)) {
    const mounts = await docker(
      "inspect",
      "--format",
      "{{range .Mounts}}{{println .Source}}{{end}}",
      id,
    );
    if (!mounts.split("\n").some((mount) => mount.startsWith(`${root}/`))) continue;
    await docker("stop", id);
    await docker("rm", id);
  }
}

/** A screen test may stop the screen it created, never an existing development Bot's computer. */
export async function testComputer(
  stack: StackUrls,
  cookies: readonly StateCookie[],
  profileName: string,
  name: string,
) {
  const botId = await createBot(
    stack,
    { profileName, name, hue: 200, role: "", soul: "" },
    cookies,
  );
  const command = (...args: string[]) =>
    run("hermes", ["-p", profileName, ...args], { env, timeout: 60_000 });
  let sandbox = false;
  const remove = async () => {
    try {
      await command("computer-use", "screen", "stop", "--force");
    } catch {
      // A screen that has already stopped has no process left for the CLI to reach.
    }
    if (sandbox) await removeSandbox(profileName);
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000);
  };
  try {
    const status = await rpc(stack, "computer/status", { botId }, cookies, 90_000);
    if (
      typeof status === "object" &&
      status &&
      "supported" in status &&
      status.supported === false
    ) {
      // Hermes can host Xvnc inside its Linux sandbox on a non-Linux gateway.
      // Display RPCs run in separate gateway tasks, so the sandbox belongs to this profile.
      await command("config", "set", "--force", "terminal.container_persistent", "true");
      for (const option of [
        "docker_persist_across_processes",
        "docker_mount_cwd_to_workspace",
        "docker_network",
      ])
        await command("config", "set", "--force", `terminal.${option}`, "false");
      sandbox = true;
      await rpc(stack, "computer/setCommandPlace", { botId, place: "docker" }, cookies, 120_000);
    }
    return { botId, remove };
  } catch (error) {
    await remove();
    throw error;
  }
}
