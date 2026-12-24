import { join } from "node:path";

import {
  session,
  type BrowserWindow,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type WebPreferences,
} from "electron";

import { originOf, SETUP_SCHEME } from "./navigation.ts";
import { servePage } from "./setup-page.ts";

/**
 * One of the shell's own pages, `<directory>/<host>` with the preload `<host>.cjs`: on a session no
 * workspace's page shares and that serves nothing else, without any permission.
 */
export class ShellPage {
  readonly url: string;
  private readonly directory: string;
  private readonly host: string;
  private readonly dataImages: boolean;

  constructor(directory: string, host: string, { dataImages = false } = {}) {
    this.url = `${SETUP_SCHEME}://${host}/index.html`;
    this.directory = directory;
    this.host = host;
    this.dataImages = dataImages;
  }

  /** What a window needs to hold the page. */
  preferences(): WebPreferences {
    const ses = session.fromPartition(`novogent-${this.host}`);
    if (!ses.protocol.isProtocolHandled(SETUP_SCHEME)) {
      const { dataImages } = this;
      servePage(join(this.directory, this.host), this.host, ses, { dataImages });
      ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
      ses.setPermissionCheckHandler(() => false);
    }
    return {
      session: ses,
      preload: join(this.directory, `${this.host}.cjs`),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    };
  }

  /** Whether `event` comes from this page itself in `window`, never from a frame or another page. */
  sent({ sender, senderFrame }: IpcMainEvent | IpcMainInvokeEvent, window: BrowserWindow | null) {
    return (
      window !== null &&
      sender === window.webContents &&
      senderFrame !== null &&
      senderFrame === sender.mainFrame &&
      senderFrame.origin === originOf(this.url)
    );
  }
}
