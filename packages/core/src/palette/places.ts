import type { MenuPage } from "@novogent/api/schemas/menu";

import { RAIL_PAGES, type RailPage } from "../menu-pages.ts";
import { SETTINGS_PLACES, type SettingsPlace } from "../settings/sections.ts";

/**
 * Every page the search opens. The menu's pages and the sections of Settings come from their own
 * lists, so a page added to either is found here once it has its search words.
 */

/** Who has a page or a setting; missing for everyone. */
export type PaletteNeed = "owner" | "invite";

interface PlaceWords {
  /** The translation key of its name, the one its own list shows. */
  label: string;
  /** The translation key of the place it belongs to, told under its name. */
  in?: string;
  needs?: PaletteNeed;
}

/** Pages neither list has a row for: they are opened from another page. */
const OTHER_PAGES = {
  home: { to: "/", label: "palette.pages.home" },
  settings: { to: "/settings", label: "settings.title" },
  people: { to: "/people", label: "people.title", needs: "invite" },
  colleagues: { to: "/colleagues", label: "colleagues.title", in: "shell.forYou.title" },
  handedOver: { to: "/files/handed-over", label: "files.handedOver.title", in: "shell.files" },
  bringOver: { to: "/bring-over", label: "palette.pages.bringOver" },
  transfer: {
    to: "/settings/transfer",
    label: "settings.rows.transfer",
    in: "settings.title",
    needs: "owner",
  },
  writing: { to: "/settings/writing", label: "readyJobs.style.title", in: "settings.title" },
  mailAddresses: { to: "/settings/mail", label: "mail.my.title", in: "settings.title" },
  localModels: {
    to: "/settings/local-models",
    label: "localModels.title",
    in: "settings.title",
  },
  logs: {
    to: "/settings/logs",
    label: "settings.logs.title",
    in: "settings.title",
    needs: "owner",
  },
  changes: {
    to: "/settings/changes",
    label: "settings.rows.changes",
    in: "settings.title",
    needs: "owner",
  },
} as const satisfies Record<string, PlaceWords & { to: string }>;

export type PalettePage =
  | `menu.${MenuPage}`
  | `section.${SettingsPlace["id"]}`
  | keyof typeof OTHER_PAGES;

/** The address of a page the search opens. */
export type PalettePath =
  | RailPage["to"]
  | SettingsPlace["to"]
  | (typeof OTHER_PAGES)[keyof typeof OTHER_PAGES]["to"];

export interface PalettePlace extends PlaceWords {
  page: PalettePage;
  to: PalettePath;
}

const other = (Object.keys(OTHER_PAGES) as (keyof typeof OTHER_PAGES)[]).map(
  (page): PalettePlace => ({ page, ...OTHER_PAGES[page] }),
);

export const PALETTE_PLACES: readonly PalettePlace[] = [
  ...RAIL_PAGES.map(({ id, to, label }): PalettePlace => ({ page: `menu.${id}`, to, label })),
  ...SETTINGS_PLACES.map(({ id, to, owner }): PalettePlace => ({
    page: `section.${id}`,
    to,
    label: `settings.sections.${id}`,
    in: "settings.title",
    ...(owner ? { needs: "owner" } : {}),
  })),
  ...other,
];

const byPage = new Map(PALETTE_PLACES.map((place) => [place.page, place]));

export function palettePlace(page: PalettePage): PalettePlace {
  const place = byPage.get(page);
  if (!place) throw new Error(`The search has no page "${page}"`);
  return place;
}
