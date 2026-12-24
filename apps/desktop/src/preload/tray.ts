/**
 * The preload of the menu bar's panel, and of nothing else. The main process takes these messages
 * from the panel's page alone (`main/tray-panel.ts`).
 */
import { contextBridge, ipcRenderer } from "electron";

import { TRAY_CHANNELS, type TrayPress } from "../shared/tray.ts";

contextBridge.exposeInMainWorld(
  "novogentTray",
  Object.freeze({
    state: () => ipcRenderer.invoke(TRAY_CHANNELS.state),
    drawn: (height: number) => ipcRenderer.send(TRAY_CHANNELS.drawn, height),
    press: (press: TrayPress) => ipcRenderer.send(TRAY_CHANNELS.press, press),
    onChanged: (next: () => void) => {
      ipcRenderer.on(TRAY_CHANNELS.changed, () => next());
    },
  }),
);
