/**
 * Bots' work on this computer, for every workspace in the app (ADR-031). `followDevices` is the one
 * way in: until the shell calls it, no link is open, no mark is given and nothing is drawn.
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
import { Press } from "../../shared/press.ts";
import { companyClient, type SessionFetch } from "../follower.ts";
import type { Company } from "../state.ts";
import type { Translate } from "../strings.ts";
import { Consents, machineName } from "./consent.ts";
import { commandEnvironment } from "./environment.ts";
import { killAllNow } from "./executor.ts";
import { hermesHomes, runsHere } from "./homes.ts";
import { Questions, questionBox } from "./question.ts";
import { Runs } from "./runs.ts";
import { findShell } from "./shell.ts";
import { DeviceWorkspace } from "./workspace.ts";

/** What this needs of the shell. */
export interface DeviceShell {
  /** The session a workspace's pages use. */
  session: (id: string) => Session;
  /** The workspace page that sent a message, in a window the person sees; null for anything else. */
  pageOf: (event: IpcMainInvokeEvent) => { id: string; server: string } | null;
  /** The window that shows `contents` while the person sees it and the app is not locked. */
  windowOf: (contents: WebContents) => BrowserWindow | null;
  t: () => Translate;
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

interface Followed {
  server: string;
  workspace: DeviceWorkspace;
  stop: () => void;
}

class Devices {
  /** What ran since the app started, for the app's own window. */
  readonly runs = new Runs();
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
    if (this.bash === null) return;
    for (const { id, server, local } of companies)
      if (!local && !this.followed.has(id))
        this.followed.set(id, this.open(this.shell.session(id), server, this.bash));
  }

  /** Ends every command, question and grant of every workspace. */
  stopEverything(): void {
    for (const { workspace } of this.followed.values()) workspace.stopEverything();
  }

  private open(ses: Session, server: string, shell: string): Followed {
    const fetch: SessionFetch = (url, init) => ses.fetch(url, init);
    const client = companyClient(server, fetch);
    const workspace = new DeviceWorkspace({
      server,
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
      botName: async (id) => (await client.bots.list()).find((bot) => bot.id === id)?.name ?? null,
      ask: async (question, contents, signal) => {
        const window = this.shell.windowOf(contents as WebContents);
        if (!window) return null;
        const box = questionBox(question, this.shell.t());
        const { response } = await dialog.showMessageBox(window, { ...box, signal });
        // Locked or put away meanwhile, nobody who may answer has seen it.
        return this.shell.windowOf(contents as WebContents) === window ? response : null;
      },
      runsHere: (home, computer) => runsHere(home, computer, hermesHomes(this.shell.novogentHomes)),
      machine: { shell, home: homedir(), env: () => commandEnvironment(process.env, appFolders()) },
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
    void workspace.run();
    return {
      server,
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
    if (!this.presses.get(event.sender)?.take(Date.now(), SEND_WITHIN_MS)) return null;
    return followed.workspace.mark(place.data, event.sender);
  }

  private quit(): void {
    // First, because the rest waits for the system between two steps and a quitting app does not.
    killAllNow();
    for (const { stop } of this.followed.values()) stop();
    this.followed.clear();
  }
}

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

/** Follows the workspaces in the app, now and at each later call with the list as it then is. */
export function followDevices(companies: readonly Company[], shell: DeviceShell): Devices {
  devices ??= new Devices(shell);
  devices.follow(companies);
  return devices;
}
