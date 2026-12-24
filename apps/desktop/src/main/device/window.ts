import {
  BrowserWindow,
  ipcMain,
  type BrowserWindowConstructorOptions,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from "electron";
import { z } from "zod";

import { COMPUTER_CHANNELS, type ComputerState } from "../../shared/computer.ts";
import { ShellPage } from "../shell-page.ts";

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
  private readonly page: ShellPage;
  private window: BrowserWindow | null = null;

  constructor(options: ComputerWindowOptions) {
    this.options = options;
    this.page = new ShellPage(options.directory, "computer");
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
      webPreferences: this.page.preferences(),
    });
    this.window = window;
    window.on("closed", () => (this.window = null));
    void window.loadURL(this.page.url).catch(() => undefined);
  }

  close(): void {
    this.window?.destroy();
  }

  /** Has the page read everything again. */
  tell(): void {
    this.window?.webContents.send(COMPUTER_CHANNELS.changed);
  }

  private own(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
    return this.page.sent(event, this.window);
  }
}
