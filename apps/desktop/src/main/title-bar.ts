import type { BrowserWindowConstructorOptions } from "electron";
import { z } from "zod";

import { FRAME_GROUND, oklchToRgb, toHex } from "./icon.ts";

/**
 * The window's buttons' height, in window pixels at any zoom: the page draws its first
 * row as high (`env(titlebar-area-height)`), so the system's buttons stand centred in it.
 */
export const TITLE_BAR_HEIGHT = 52;

/**
 * A Mac's window buttons are 14 px high; 18 px in from the edge, where the rail's rows start, they
 * sit centred in the row.
 */
const TRAFFIC_LIGHTS = { x: 18, y: (TITLE_BAR_HEIGHT - 14) / 2 };

/** The frame's black and its ink (`--ng-ink` of the dark palette), where the window's buttons sit. */
export const TITLE_BAR_COLORS = {
  color: FRAME_GROUND,
  symbolColor: toHex(oklchToRgb(0.93, 0, 0)),
} as const;

/**
 * The main window draws no system title bar: the page's top row is the title bar, and the
 * system's own window buttons sit over it (the traffic lights on a Mac, the caption buttons with
 * snap layouts on Windows, the desktop theme's buttons in its button layout on Linux). The page
 * reads where they are through the Window Controls Overlay (`env(titlebar-area-*)`).
 */
export function titleBarOptions(
  platform: NodeJS.Platform,
): Pick<
  BrowserWindowConstructorOptions,
  "titleBarStyle" | "titleBarOverlay" | "trafficLightPosition"
> {
  if (platform === "darwin") {
    return {
      titleBarStyle: "hidden",
      titleBarOverlay: { height: TITLE_BAR_HEIGHT },
      trafficLightPosition: TRAFFIC_LIGHTS,
    };
  }
  return {
    titleBarStyle: "hidden",
    titleBarOverlay: { height: TITLE_BAR_HEIGHT, ...TITLE_BAR_COLORS },
  };
}

/** Where the page asks the application menu to open: under its menu button, in window pixels. */
export const menuPointSchema = z.object({
  x: z.number().min(0).max(100_000),
  y: z.number().min(0).max(100_000),
});
