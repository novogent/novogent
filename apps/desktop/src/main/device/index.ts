/**
 * Bots' work on this computer, for every workspace in the app (ADR-031). `followDevices` is the one
 * way in.
 */
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import {
  app,
  dialog,
  ipcMain,
  webContents,
  type BrowserWindow,
  type Cookie,
  type InputEvent,
  type IpcMainInvokeEvent,
  type Session,
  type WebContents,
} from "electron";
import { z } from "zod";

import { CHANNELS } from "../../shared/channels.ts";
import type { ComputerState } from "../../shared/computer.ts";
import { Press } from "../../shared/press.ts";
import { companyClient, type SessionFetch } from "../follower.ts";
import type { Company } from "../state.ts";
import type { Strings } from "../strings.ts";
import { Consents, machineName } from "./consent.ts";
import { commandEnvironment } from "./environment.ts";
import { killAllNow } from "./executor.ts";
import { hermesHomes, runsHere } from "./homes.ts";
import { Questions, questionBox, shown } from "./question.ts";
import { Runs } from "./runs.ts";
import { findShell } from "./shell.ts";
import { ComputerWindow, type ComputerWindowOptions } from "./window.ts";
import { DeviceWorkspace } from "./workspace.ts";

/** What this needs of the shell. */
export interface DeviceShell {
  /** The session a workspace's pages use. */
  session: (id: string) => Session;
  /** The workspace page that sent a message, in a window the person sees; null for anything else. */
  pageOf: (event: IpcMainInvokeEvent) => { id: string; server: string } | null;
  /** The window that shows `contents` while the person sees it and the app is not locked. */
  windowOf: (contents: WebContents) => BrowserWindow | null;
  strings: () => Strings;
  /** Where the built preloads and pages lie. */
  directory: string;
  look: ComputerWindowOptions["look"];
  /** The first command started or the last one ended. */
  changed: () => void;
  /** The folders a Novogent installed on this computer may keep its files in. */
  novogentHomes: readonly string[];
}

/** A message leaves as the answer to a press, not a while after it. */
const SEND_WITHIN_MS = 5_000;
const PRESSES: ReadonlySet<InputEvent["type"]> = new Set([
  "mouseUp",
  "rawKeyDown",
  "keyDown",
  "touchEnd",
  "gestureTap",
]);
/** better-auth's cookie of a sign-in, whose name a prefix may precede. */
const SIGN_IN = /(?:^|[.-])session_token$/;

const placeSchema = z.strictObject({
  botId: z.string().min(1).max(200),
  topic: z.string().min(1).max(200).nullable(),
});
const signedInSchema = z.object({ user: z.object({ id: z.string().min(1) }) }).nullable();

const NAME_MOST = 60;
const COMMAND_MOST = 400;
const SCRIPT_MOST = 8_000;

interface Followed {
  server: string;
  /** The Bots' names as the workspace last gave them. */
  names: Map<string, string>;
  /** Reads the names again. */
  learn: () => void;
  workspace: DeviceWorkspace;
  stop: () => void;
}

class Devices {
  private readonly runs = new Runs();
  private readonly window: ComputerWindow;
  private running = 0;
  private readonly shell: DeviceShell;
  private readonly bash = findShell();
  private readonly consents: Consents;
  private readonly questions = new Questions();
  private readonly followed = new Map<string, Followed>();
  /**
   * The person's presses as the main process itself hands them to a window. Unlike `CHANNELS.press`
   * nothing in a page's process has a say in them.
   */
  private readonly presses = new WeakMap<WebContents, Press>();

  constructor(shell: DeviceShell) {
    this.shell = shell;
    this.consents = new Consents(
      join(app.getPath("userData"), "device.json"),
      machineName(),
      console.warn,
    );
    this.window = new ComputerWindow({
      directory: shell.directory,
      title: () => shell.strings().t("work.title"),
      look: shell.look,
      state: () => this.state(),
      allow: (id, bot, allowed) => this.followed.get(id)?.workspace.setAllowed(bot, allowed),
      stop: () => this.stopEverything(),
    });
    this.runs.follow(() => this.tell());
    for (const contents of webContents.getAllWebContents()) this.hear(contents);
    app.on("web-contents-created", (_event, contents) => this.hear(contents));
    app.on("will-quit", () => this.quit());
    ipcMain.handle(CHANNELS.deviceMark, (event, raw: unknown) => this.mark(event, raw));
  }

  /** Links every workspace in the app but those whose Novogent runs here, and lets go of the rest. */
  follow(companies: readonly Company[]): void {
    for (const [id, { server, stop }] of this.followed) {
      if (companies.some((company) => company.id === id && company.server === server)) continue;
      stop();
      this.followed.delete(id);
      this.consents.forget(server);
    }
    for (const { id, server, local } of companies)
      if (!local && !this.followed.has(id))
        this.followed.set(id, this.link(this.shell.session(id), server, this.bash));
  }

  /** Whether a workspace is linked whose Bots could work here. */
  get any(): boolean {
    return this.followed.size > 0;
  }

  /** How many commands run on this computer now, for the tray. */
  get working(): number {
    return this.runs.running;
  }

  /** Opens the app's own window about Bots on this computer. */
  open(): void {
    for (const { learn } of this.followed.values()) learn();
    this.window.open();
  }

  /** Ends every command, question and grant of every workspace. */
  stopEverything(): void {
    for (const { workspace } of this.followed.values()) workspace.stopEverything();
  }

  /** The app signed out of every workspace: its window closes, and what it showed is gone. */
  forget(): void {
    this.window.close();
    for (const { names, workspace } of this.followed.values()) {
      workspace.forget();
      names.clear();
    }
    this.runs.clear();
  }

  private tell(): void {
    this.window.tell();
    if (this.running === this.runs.running) return;
    this.running = this.runs.running;
    this.shell.changed();
  }

  private state(): ComputerState {
    const { language, computerStrings } = this.shell.strings();
    const followed = [...this.followed];
    const hostOf = (server: string) => new URL(server).host;
    const nameIn = (names: Map<string, string> | undefined, bot: string) => names?.get(bot) ?? null;
    return {
      language,
      strings: computerStrings(),
      shell: this.bash !== null,
      workspaces: followed.map(([id, { server, names, workspace }]) => ({
        id,
        host: hostOf(server),
        standing: workspace.standing(),
        bots: workspace
          .answers()
          .map(({ bot, allowed }) => ({ id: bot, name: nameIn(names, bot), allowed })),
      })),
      running: this.runs.running,
      runs: this.runs.read().map(({ id, at, server, bot, command, scripts, result }) => ({
        id,
        at,
        host: followed.length > 1 ? hostOf(server) : null,
        bot: nameIn(followed.find(([, each]) => each.server === server)?.[1].names, bot),
        command: shown(command, COMMAND_MOST),
        script: scripts.map((each) => shown(each, SCRIPT_MOST)).join("\n\n"),
        result,
      })),
    };
  }

  private link(ses: Session, server: string, shell: string | null): Followed {
    const fetch: SessionFetch = (url, init) => ses.fetch(url, init);
    const client = companyClient(server, apart(ses));
    const names = new Map<string, string>();
    const list = async () => {
      const bots = await client.bots.list();
      names.clear();
      for (const { id, name } of bots) names.set(id, shown(name, NAME_MOST));
      this.window.tell();
    };
    const learn = () => void list().catch(() => undefined);
    const workspace = new DeviceWorkspace({
      server,
      development: !app.isPackaged,
      account: async (signal) => {
        const response = await fetch(`${server}/api/auth/get-session`, {
          credentials: "include",
          signal,
        });
        if (!response.ok) return null;
        return signedInSchema.parse(await response.json())?.user.id ?? null;
      },
      open: (computer, signal) => client.devices.link({ computer, ...SYSTEM }, { signal }),
      answer: (answer) => client.devices.answer(answer),
      report: (said) => client.devices.allowed(said),
      changed: () => this.window.tell(),
      botName: async (id) => {
        await list();
        return names.get(id) ?? null;
      },
      ask: async (question, contents, signal) => {
        const window = this.shell.windowOf(contents as WebContents);
        if (!window) return null;
        const box = questionBox(question, this.shell.strings().t);
        const { response } = await dialog.showMessageBox(window, { ...box, signal });
        // Locked or put away meanwhile, nobody who may answer has seen it.
        return this.shell.windowOf(contents as WebContents) === window ? response : null;
      },
      runsHere: (home, computer) => runsHere(home, computer, hermesHomes(this.shell.novogentHomes)),
      machine: {
        shell: shell ?? "",
        home: homedir(),
        env: () => commandEnvironment(process.env, appFolders()),
      },
      consents: this.consents,
      questions: this.questions,
      runs: this.runs,
      log: console.warn,
    });
    const { hostname } = new URL(server);
    const signIns = new Map<string, string>();
    void ses.cookies.get({ url: server }).then((cookies) => {
      for (const { name, value } of cookies) if (!signIns.has(name)) signIns.set(name, value);
    });
    const changed = (_event: unknown, cookie: Cookie, cause: string, removed: boolean) => {
      if (!SIGN_IN.test(cookie.name) || cookie.domain?.replace(/^\./, "") !== hostname) return;
      // Each renewal writes the cookie anew, first taking the earlier one out.
      if (removed ? cause === "overwrite" : signIns.get(cookie.name) === cookie.value) return;
      if (removed) signIns.delete(cookie.name);
      else signIns.set(cookie.name, cookie.value);
      workspace.signInChanged();
    };
    ses.cookies.on("changed", changed);
    // Without a shell this computer is not offered, and the app's window says why.
    if (shell !== null) void workspace.run();
    return {
      server,
      names,
      learn,
      workspace,
      stop: () => {
        ses.cookies.off("changed", changed);
        workspace.stop();
      },
    };
  }

  private hear(contents: WebContents): void {
    contents.on("input-event", (_event, { type, modifiers }) => {
      if (!PRESSES.has(type) || modifiers?.includes("isautorepeat")) return;
      const press = this.presses.get(contents) ?? new Press();
      press.note(Date.now());
      this.presses.set(contents, press);
    });
  }

  private mark(event: IpcMainInvokeEvent, raw: unknown) {
    const page = this.shell.pageOf(event);
    const place = placeSchema.safeParse(raw);
    const followed = page && this.followed.get(page.id);
    if (!followed || followed.server !== page.server || !place.success) return null;
    // Without a press the page learns only that, and only where the workspace's rule allows a mark.
    if (!this.presses.get(event.sender)?.take(Date.now(), SEND_WITHIN_MS))
      return followed.workspace.standing() === "open" ? { missed: true } : null;
    return followed.workspace.mark(place.data, event.sender);
  }

  private quit(): void {
    // First, because the rest waits for the system between two steps and a quitting app does not.
    killAllNow();
    for (const { stop } of this.followed.values()) stop();
    this.followed.clear();
  }
}

/**
 * Requests on connections of their own. Chromium opens six to a server without HTTP/2, and a page
 * that waits for slow answers holds them all: the word that a message came from here, or that a
 * command ended, would wait behind it. Requests without the session's credentials do not share
 * them, so the sign-in is added by hand, and no redirect may carry it elsewhere.
 */
const apart =
  (ses: Session): SessionFetch =>
  async (url, init) => {
    const headers = new Headers(init.headers);
    const cookies = await ses.cookies.get({ url });
    headers.set("cookie", cookies.map(({ name, value }) => `${name}=${value}`).join("; "));
    return ses.fetch(url, { ...init, headers, credentials: "omit", redirect: "error" });
  };

const SYSTEM = {
  os:
    process.platform === "darwin"
      ? ("macos" as const)
      : process.platform === "win32"
        ? ("windows" as const)
        : ("linux" as const),
  arch: process.arch === "arm64" ? ("arm64" as const) : ("x64" as const),
};

/** Where the app itself lies, whose folders a command's `PATH` leaves out. */
const appFolders = (): string[] => [
  app.getAppPath(),
  dirname(process.execPath),
  app.getPath("userData"),
  ...(process.env.APPDIR ? [process.env.APPDIR] : []),
];

let devices: Devices | null = null;

export type { Devices };

/** Follows the workspaces in the app, now and at each later call with the list as it then is. */
export function followDevices(companies: readonly Company[], shell: DeviceShell): Devices {
  devices ??= new Devices(shell);
  devices.follow(companies);
  return devices;
}
