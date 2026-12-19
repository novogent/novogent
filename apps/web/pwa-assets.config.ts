import { NOVOGENT_MARK, oklchHex } from "@novogent/tokens";
import { defineConfig, minimal2023Preset as preset } from "@vite-pwa/assets-generator/config";

// The source is the app icon, the mark on its lime tile, so the tab icon reads on light and dark
// tab bars alike; maskable and Apple icons fill their square with the tile's lime, not white.
const { l, c, h } = NOVOGENT_MARK.lime;
const onTile = { padding: 0, resizeOptions: { background: oklchHex(l, c, h) } };

export default defineConfig({
  headLinkOptions: {
    preset: "2023",
  },
  preset: {
    ...preset,
    maskable: { ...preset.maskable, ...onTile },
    apple: { ...preset.apple, ...onTile },
  },
  images: ["public/app-icon.svg"],
});
