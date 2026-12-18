import { execFile } from "node:child_process";
import { userInfo } from "node:os";
import { delimiter } from "node:path";
import { stripVTControlCharacters } from "node:util";

// An app opened from the Dock, Finder or a desktop menu starts with a bare PATH, without the
// folders the person's shell profile adds (Homebrew, ~/.local/bin), so the installer would miss
// programs a terminal finds: Hermes, Docker, cloudflared.

const MARK = "__NOVOGENT_SHELL_ENV__";
const TAKEN = ["PATH", "HERMES_HOME"] as const;
type Taken = Partial<Record<(typeof TAKEN)[number], string>>;

const isTaken = (key: string): key is (typeof TAKEN)[number] =>
  (TAKEN as readonly string[]).includes(key);

/** The taken variables from `env` output between the marks; a shell's greeting falls outside. */
export function parseShellEnv(output: string): Taken {
  const found: Taken = {};
  const body = output.split(MARK)[1];
  if (!body) return found;
  for (const line of stripVTControlCharacters(body).split("\n")) {
    const at = line.indexOf("=");
    const key = line.slice(0, at);
    if (at > 0 && isTaken(key)) found[key] = line.slice(at + 1);
  }
  return found;
}

/** The shell's folders first, then the ones this process started with, each once. */
export const mergePath = (shell: string, own: string | undefined): string =>
  [...new Set([...shell.split(delimiter), ...(own ?? "").split(delimiter)].filter(Boolean))].join(
    delimiter,
  );

/**
 * Takes PATH and HERMES_HOME from the person's login shell into this process, as a terminal has
 * them. A shell that fails or takes longer than `timeoutMs` leaves the environment as it is.
 * Windows keeps its own: programs there get the person's PATH from the registry.
 */
export function adoptLoginShell(timeoutMs = 10_000): Promise<void> {
  if (process.platform === "win32") return Promise.resolve();
  const shell = process.env.SHELL || userInfo().shell || "/bin/sh";
  const script = `printf '%s' '${MARK}'; command env; printf '%s' '${MARK}'; exit`;
  return new Promise((done) => {
    execFile(
      shell,
      ["-ilc", script],
      {
        // Oh My Zsh's update check and tmux plugin would hold the shell open.
        env: {
          ...process.env,
          DISABLE_AUTO_UPDATE: "true",
          ZSH_TMUX_AUTOSTARTED: "true",
          ZSH_TMUX_AUTOSTART: "false",
        },
        timeout: timeoutMs,
        maxBuffer: 1 << 20,
        encoding: "utf8",
      },
      (_error, stdout) => {
        const found = parseShellEnv(stdout);
        if (found.PATH) process.env.PATH = mergePath(found.PATH, process.env.PATH);
        if (found.HERMES_HOME && !process.env.HERMES_HOME)
          process.env.HERMES_HOME = found.HERMES_HOME;
        done();
      },
    );
  });
}
