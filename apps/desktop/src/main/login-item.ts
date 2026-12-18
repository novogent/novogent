/**
 * Whether Novogent opens when the person signs in to this computer. The system keeps the answer
 * and the shell reads it from there every time, so a change made in the system's own settings
 * shows in Novogent: a login item on macOS, the Run key on Windows, and on Linux, where Electron
 * has no login items, an entry in the XDG autostart folder.
 */
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

import type { App } from "electron";

import { appName } from "./identity.ts";

/** `approval`: macOS holds Novogent as a login item but waits for the person to allow it. */
export type LoginItemState = "on" | "off" | "approval";

export interface LoginItem {
  state(): LoginItemState;
  /** Returns what the system holds afterwards, which stays as it was when the change failed. */
  set(on: boolean): LoginItemState;
  /** Points an entry that is on at the program running now, as an AppImage moves on an update. */
  refresh(): void;
}

/**
 * The login item of the running app, or null where it cannot open itself at login: a development
 * run on macOS would register Electron's own app. A development run elsewhere registers the same
 * command it was started with, under a name of its own beside the installed app's.
 */
export function systemLoginItem(app: App, appId: string): LoginItem | null {
  const dev = !app.isPackaged;
  const appPath = app.getAppPath();
  if (process.platform === "darwin") return dev ? null : macLoginItem(app);
  if (process.platform === "win32") {
    return windowsLoginItem(app, {
      path: process.execPath,
      args: dev ? [`"${appPath}"`] : [],
      name: dev ? `${appId}.dev` : appId,
    });
  }
  const appImage = process.env.APPIMAGE;
  // Inside an AppImage the executable sits in a mount that goes away when it quits.
  const program = appImage && isAbsolute(appImage) ? appImage : process.execPath;
  return linuxLoginItem(
    autostartFile(process.env, homedir(), dev ? "novogent-dev" : "novogent"),
    appName(!dev),
    dev ? [process.execPath, appPath] : [program],
  );
}

function macLoginItem(app: App): LoginItem {
  const state = (): LoginItemState => {
    const current = app.getLoginItemSettings();
    if (current.status === "requires-approval") return "approval";
    return current.openAtLogin ? "on" : "off";
  };
  return {
    state,
    set(on) {
      app.setLoginItemSettings({ openAtLogin: on });
      return state();
    },
    refresh() {},
  };
}

function windowsLoginItem(
  app: App,
  entry: { path: string; args: string[]; name: string },
): LoginItem {
  // `executableWillLaunchAtLogin` is false while Task Manager has the entry turned off.
  const state = (): LoginItemState =>
    app.getLoginItemSettings({ path: entry.path, args: entry.args }).executableWillLaunchAtLogin
      ? "on"
      : "off";
  return {
    state,
    set(on) {
      app.setLoginItemSettings({ openAtLogin: on, ...entry });
      return state();
    },
    refresh() {},
  };
}

/** The autostart folder is `$XDG_CONFIG_HOME/autostart`, or `~/.config/autostart` without one. */
export function autostartFile(env: NodeJS.ProcessEnv, home: string, name: string): string {
  const config = env.XDG_CONFIG_HOME;
  const base = config && isAbsolute(config) ? config : join(home, ".config");
  return join(base, "autostart", `${name}.desktop`);
}

/**
 * One argument of an Exec line. The Desktop Entry spec quotes it and escapes `"`, `` ` ``, `$`
 * and `\` inside the quotes, then escapes every backslash again for the file's string value.
 */
function execArgument(value: string): string {
  const quoted = `"${value.replace(/["`$\\]/g, "\\$&")}"`;
  return quoted.replace(/\\/g, "\\\\").replace(/%/g, "%%").replace(/\n/g, "\\n");
}

export const execLine = (command: readonly string[]): string => command.map(execArgument).join(" ");

export function autostartEntry(name: string, command: readonly string[]): string {
  return [
    "[Desktop Entry]",
    "Type=Application",
    `Name=${name}`,
    `Exec=${execLine(command)}`,
    "Icon=novogent",
    "Terminal=false",
    "X-GNOME-Autostart-enabled=true",
    "",
  ].join("\n");
}

/** The keys of the file's `[Desktop Entry]` group, by line number; other groups are not read. */
function entryKeys(lines: readonly string[]): Map<string, { line: number; value: string }> {
  const keys = new Map<string, { line: number; value: string }>();
  let group = "";
  lines.forEach((raw, line) => {
    const text = raw.trim();
    if (text.startsWith("[")) group = text;
    if (group !== "[Desktop Entry]") return;
    const equals = text.indexOf("=");
    if (equals > 0) keys.set(text.slice(0, equals).trim(), { line, value: text.slice(equals + 1) });
  });
  return keys;
}

/** An entry is on unless it hides itself, which is how desktops' startup settings turn one off. */
export function autostartOn(content: string): boolean {
  const keys = entryKeys(content.split(/\r?\n/));
  return (
    keys.has("Exec") &&
    keys.get("Hidden")?.value.trim() !== "true" &&
    keys.get("X-GNOME-Autostart-enabled")?.value.trim() !== "false"
  );
}

/** The entry with its Exec line pointing at `command`, every other line as it was. */
export function withExec(content: string, command: readonly string[]): string {
  const lines = content.split("\n");
  const exec = entryKeys(lines).get("Exec");
  if (!exec) return content;
  lines[exec.line] = `Exec=${execLine(command)}`;
  return lines.join("\n");
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function linuxLoginItem(file: string, name: string, command: readonly string[]): LoginItem {
  const read = (): string | null => {
    try {
      return readFileSync(file, "utf8");
    } catch {
      return null;
    }
  };
  const write = (content: string) => {
    mkdirSync(dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    writeFileSync(temporary, content);
    renameSync(temporary, file);
  };
  const state = (): LoginItemState => {
    const content = read();
    return content !== null && autostartOn(content) ? "on" : "off";
  };
  return {
    state,
    set(on) {
      try {
        if (on) write(autostartEntry(name, command));
        else rmSync(file, { force: true });
      } catch (error) {
        console.warn(`Novogent could not change ${file}: ${messageOf(error)}`);
      }
      return state();
    },
    refresh() {
      const content = read();
      if (content === null || !autostartOn(content)) return;
      const next = withExec(content, command);
      if (next === content) return;
      try {
        write(next);
      } catch (error) {
        console.warn(`Novogent could not update ${file}: ${messageOf(error)}`);
      }
    },
  };
}
