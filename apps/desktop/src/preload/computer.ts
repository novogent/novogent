/**
 * The preload of the app's own window about Bots on this computer, and of nothing else. The main
 * process takes these messages from that window's page alone (`main/device/window.ts`).
 */
import { contextBridge, ipcRenderer } from "electron";

import { COMPUTER_CHANNELS } from "../shared/computer.ts";

contextBridge.exposeInMainWorld(
  "novogentComputer",
  Object.freeze({
    state: () => ipcRenderer.invoke(COMPUTER_CHANNELS.state),
    allow: (workspace: string, bot: string, allowed: boolean) =>
      ipcRenderer.send(COMPUTER_CHANNELS.allow, { workspace, bot, allowed }),
    stop: () => ipcRenderer.send(COMPUTER_CHANNELS.stop),
    onChanged: (next: () => void) => {
      ipcRenderer.on(COMPUTER_CHANNELS.changed, () => next());
    },
  }),
);
