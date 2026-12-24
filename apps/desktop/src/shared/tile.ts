import { hueHex, inkOn } from "@novogent/tokens";

import { make } from "./page.ts";

/** What a workspace's tile is drawn from. */
export interface TileLook {
  name: string;
  hue: number | null;
  colour: string | null;
  /** A picture as a data URL. */
  logo: string | null;
}

/** A workspace's tile, its logo on its colour or its initial. `size` sets its box and its letter. */
export function workspaceTile(workspace: TileLook, size: string): HTMLElement {
  const colour = workspace.colour ?? (workspace.hue === null ? null : hueHex(workspace.hue));
  const ink =
    colour === null
      ? "bg-fill-3 text-ink-2"
      : inkOn(colour) === "dark"
        ? "on-light text-ink"
        : "on-dark text-ink";
  const tile = make(
    "span",
    `grid shrink-0 place-items-center overflow-hidden font-medium ${size} ${ink}`,
  );
  tile.setAttribute("aria-hidden", "true");
  if (colour !== null) tile.style.background = colour;
  if (workspace.logo) {
    const logo = make("img", "size-full object-contain");
    logo.alt = "";
    logo.src = workspace.logo;
    tile.append(logo);
  } else {
    tile.append((/[\p{L}\p{N}]/u.exec(workspace.name)?.[0] ?? "?").toLocaleUpperCase());
  }
  return tile;
}
