import { useEffect } from "react";

import { deferred } from "@/lib/deferred";

import { SettingArrival } from "./arrival";
import { usePaletteShortcuts } from "./keys";
import { closeLayer, useLayer } from "./state";

const layers = deferred(() => import("./palette").then((module) => module.PaletteLayers));

/** Starts downloading the palette as a pointer or focus nears a control that opens it. */
export const preloadPalette = layers.preload;

/**
 * The palette and the shortcut help, mounted once in the app frame. The shortcuts listen from the
 * start; the layers download on their first opening, or earlier on `preloadPalette`, and a failed
 * download closes the layer so the next press tries again.
 */
export function PaletteLayer() {
  usePaletteShortcuts();
  const layer = useLayer();
  const Layers = layers.useLoaded();
  useEffect(() => {
    if (layer !== null && !Layers) layers.load().catch(closeLayer);
  }, [layer, Layers]);
  return (
    <>
      <SettingArrival />
      {Layers ? <Layers /> : null}
    </>
  );
}
