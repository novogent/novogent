import { spawn, type SpawnOptions } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { toQR } from "toqr";

/**
 * The `novogent` package this command runs from: `bin/novogent.mjs` sits one folder below it, beside
 * `server/`, `web/`, `hermes-plugin/`, `migrations/` and `templates/`.
 */
export function packageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
}

/**
 * Runs a program with the person's terminal attached (an installer that asks for a sudo password,
 * a browser sign-in that prints a link) and resolves its exit code.
 */
export function runAttached(
  command: string,
  args: readonly string[],
  options: SpawnOptions = {},
): Promise<number> {
  return new Promise((done) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.on("error", () => done(127));
    child.on("exit", (code) => done(code ?? 1));
  });
}

/** Opens `url` in the person's browser; false where no desktop session can show one. */
export function openBrowser(url: string): boolean {
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY)
    return false;
  const [command, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd.exe", ["/d", "/c", "start", "", url]]
        : ["xdg-open", [url]];
  try {
    spawn(command, args, { stdio: "ignore", detached: true }).unref();
    return true;
  } catch {
    return false;
  }
}

/**
 * A QR code a phone's camera reads from the terminal: two rows of modules per line with half-block
 * characters, dark on the terminal's light cells, inside the quiet zone the standard asks for.
 */
export function terminalQr(value: string): string {
  const modules = toQR(value);
  const size = Math.round(Math.sqrt(modules.length));
  const quiet = 2;
  const dark = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && Boolean(modules[y * size + x]);
  const lines: string[] = [];
  for (let y = -quiet; y < size + quiet; y += 2) {
    let line = "";
    for (let x = -quiet; x < size + quiet; x += 1) {
      const top = dark(x, y);
      const bottom = dark(x, y + 1);
      line += top && bottom ? " " : top ? "▄" : bottom ? "▀" : "█";
    }
    lines.push(line);
  }
  return lines.join("\n");
}
