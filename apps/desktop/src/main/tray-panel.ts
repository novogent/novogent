import { join } from "node:path";

import { botIdSchema } from "@novogent/api/schemas/bots";
import {
  BrowserWindow,
  ipcMain,
  screen,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type Rectangle,
} from "electron";
import { z } from "zod";

import { TRAY_CHANNELS, type TrayPanelState, type TrayPress } from "../shared/tray.ts";
import { originOf, SETUP_SCHEME } from "./navigation.ts";
import { servePage } from "./setup-page.ts";
import { panelBounds, PANEL_WIDTH } from "./state.ts";

const HOST = "tray";
const PAGE = `${SETUP_SCHEME}://${HOST}/index.html`;
/** A session of its own that no workspace's page shares, and the only one that serves this page. */
const PARTITION = "novogent-tray";
/** A press on the icon takes the focus from the panel first; it closes it and does not open it again. */
const SAME_PRESS_MS = 300;

const workspace = z.string().max(200);
const pressSchema: z.ZodType<TrayPress> = z.union([
  z.strictObject({ kind: z.literal("bot"), workspace, bot: botIdSchema }),
  z.strictObject({ kind: z.literal("open"), workspace: workspace.nullable() }),
  z.strictObject({
    kind: z.enum(["quick-chat", "computer", "stop-work", "unlock", "quit", "close"]),
  }),
]);
const heightSchema = z.number().int().min(1).max(20_000);

export interface TrayPanelOptions {
  /** The folder of the built preload and pages. */
  directory: string;
  background: () => string;
  /** Where the icon stands now. */
  icon: () => Rectangle;
  state: () => TrayPanelState;
  press: (press: Exclude<TrayPress, { kind: "close" }>) => void;
  /** How long the page stays after the panel closed. */
  restAfter: number;
}

/**
 * The panel the menu bar icon opens on a Mac, in place of the system's menu. It shows only once its
 * page has drawn what is true now, so a lock never lets a name from before through.
 */
export class TrayPanel {
  private readonly options: TrayPanelOptions;
  private window: BrowserWindow | null = null;
  private opening = false;
  private closedAt = 0;
  private rest: ReturnType<typeof setTimeout> | undefined;

  constructor(options: TrayPanelOptions) {
    this.options = options;
    ipcMain.handle(TRAY_CHANNELS.state, (event) => (this.own(event) ? options.state() : null));
    ipcMain.on(TRAY_CHANNELS.drawn, (event, raw: unknown) => {
      const height = heightSchema.safeParse(raw);
      if (this.own(event) && height.success) this.place(height.data);
    });
    ipcMain.on(TRAY_CHANNELS.press, (event, raw: unknown) => {
      const press = pressSchema.safeParse(raw);
      if (!this.own(event) || !press.success) return;
      // Ending Bots' work leaves the panel open, which then shows that it ended.
      if (press.data.kind !== "stop-work") this.close();
      if (press.data.kind !== "close") options.press(press.data);
    });
  }

  /** A press on the icon. */
  toggle(): void {
    if (this.window?.isVisible()) return this.close();
    if (Date.now() - this.closedAt < SAME_PRESS_MS) return;
    clearTimeout(this.rest);
    this.opening = true;
    if (this.window) this.window.webContents.send(TRAY_CHANNELS.changed);
    else this.window = this.create();
  }

  close(): void {
    this.opening = false;
    if (!this.window?.isVisible()) return;
    this.closedAt = Date.now();
    this.window.hide();
    clearTimeout(this.rest);
    this.rest = setTimeout(() => this.window?.destroy(), this.options.restAfter);
  }

  /** Has an open panel read everything again; a closed one does when it opens. */
  tell(): void {
    if (this.window?.isVisible()) this.window.webContents.send(TRAY_CHANNELS.changed);
  }

  /** Whether `window` is the panel, which keeps to the app lock itself. */
  is(window: BrowserWindow): boolean {
    return window === this.window;
  }

  private place(height: number): void {
    const { window } = this;
    if (!window || (!this.opening && !window.isVisible())) return;
    const icon = this.options.icon();
    window.setBounds(panelBounds(icon, height, screen.getDisplayMatching(icon).workArea));
    if (!this.opening) return;
    this.opening = false;
    window.setBackgroundColor(this.options.background());
    window.show();
  }

  private create(): BrowserWindow {
    const window = new BrowserWindow({
      // A panel takes the keyboard without bringing the app and its other windows forward.
      type: "panel",
      width: PANEL_WIDTH,
      height: 200,
      show: false,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      backgroundColor: this.options.background(),
      webPreferences: {
        session: this.pages(),
        preload: join(this.options.directory, "tray.cjs"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    window.setAlwaysOnTop(true, "pop-up-menu");
    window.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
    window.excludedFromShownWindowsMenu = true;
    window.on("blur", () => this.close());
    window.on("closed", () => {
      if (this.window === window) this.window = null;
    });
    void window.loadURL(PAGE).catch(() => undefined);
    return window;
  }

  private pages() {
    const ses = session.fromPartition(PARTITION);
    if (!ses.protocol.isProtocolHandled(SETUP_SCHEME)) {
      servePage(join(this.options.directory, HOST), HOST, ses, { dataImages: true });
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
