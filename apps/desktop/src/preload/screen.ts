/**
 * The preload of the app's own page for "Show the screen", and of nothing else. The main process
 * takes these messages from that page's windows alone (`main/screen/index.ts`).
 */
import { contextBridge, ipcRenderer } from "electron";

import { SCREEN_CHANNELS } from "../shared/screen.ts";

contextBridge.exposeInMainWorld(
  "novogentScreen",
  Object.freeze({
    state: () => ipcRenderer.invoke(SCREEN_CHANNELS.state),
    ready: () => ipcRenderer.send(SCREEN_CHANNELS.ready),
    chosen: () => ipcRenderer.send(SCREEN_CHANNELS.chosen),
    windows: () => ipcRenderer.invoke(SCREEN_CHANNELS.windows),
    window: (id: string) => ipcRenderer.invoke(SCREEN_CHANNELS.window, id),
    use: (png: Uint8Array) => ipcRenderer.send(SCREEN_CHANNELS.use, png),
    cancel: () => ipcRenderer.send(SCREEN_CHANNELS.cancel),
  }),
);
