import { join } from "node:path";

import {
  BrowserWindow,
  ipcMain,
  session,
  type BrowserWindowConstructorOptions,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from "electron";
import { z } from "zod";

import { COMPUTER_CHANNELS, type ComputerState } from "../../shared/computer.ts";
import { originOf, SETUP_SCHEME } from "../navigation.ts";
import { servePage } from "../setup-page.ts";

const HOST = "computer";
const PAGE = `${SETUP_SCHEME}://${HOST}/index.html`;
/** A session of its own that no workspace's page shares, and the only one that serves this page. */
const PARTITION = "novogent-computer";
const allowSchema = z.strictObject({
  workspace: z.string().max(200),
  bot: z.string().max(200),
  allowed: z.boolean(),
});

export interface ComputerWindowOptions {
  /** The folder of the built preload and pages. */
  directory: string;
  title: () => string;
  look: () => Pick<BrowserWindowConstructorOptions, "backgroundColor" | "icon">;
  state: () => ComputerState;
  allow: (workspace: string, bot: string, allowed: boolean) => void;
  stop: () => void;
}

/** The window in which the person sees and changes what Bots may do here. Only its own page counts. */
export class ComputerWindow {
  private readonly options: ComputerWindowOptions;
  private window: BrowserWindow | null = null;

  constructor(options: ComputerWindowOptions) {
    this.options = options;
    ipcMain.handle(COMPUTER_CHANNELS.state, (event) => (this.own(event) ? options.state() : null));
    ipcMain.on(COMPUTER_CHANNELS.allow, (event, raw: unknown) => {
      const asked = allowSchema.safeParse(raw);
      if (!this.own(event) || !asked.success) return;
      options.allow(asked.data.workspace, asked.data.bot, asked.data.allowed);
    });
    ipcMain.on(COMPUTER_CHANNELS.stop, (event) => {
      if (this.own(event)) options.stop();
    });
  }

  open(): void {
    if (this.window) {
      if (this.window.isMinimized()) this.window.restore();
      this.window.show();
      this.window.focus();
      return;
    }
    const window = new BrowserWindow({
      width: 480,
      height: 640,
      minWidth: 360,
      minHeight: 420,
      title: this.options.title(),
      autoHideMenuBar: true,
      ...this.options.look(),
      webPreferences: {
        session: this.pages(),
        preload: join(this.options.directory, "computer.cjs"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    this.window = window;
    window.on("closed", () => (this.window = null));
    void window.loadURL(PAGE).catch(() => undefined);
  }

  close(): void {
    this.window?.destroy();
  }

  /** Has the page read everything again. */
  tell(): void {
    this.window?.webContents.send(COMPUTER_CHANNELS.changed);
  }

  private pages() {
    const ses = session.fromPartition(PARTITION);
    if (!ses.protocol.isProtocolHandled(SETUP_SCHEME)) {
      servePage(join(this.options.directory, HOST), HOST, ses);
      ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
    }
    return ses;
  }

  private own(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
    const { sender, senderFrame } = event;
    return (
      this.window !== null &&
      sender === this.window.webContents &&
      senderFrame !== null &&
      senderFrame === sender.mainFrame &&
      senderFrame.origin === originOf(PAGE)
    );
  }
}
