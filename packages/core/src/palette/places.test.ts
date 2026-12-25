import assert from "node:assert/strict";
import { test } from "node:test";

import { MENU_PAGES } from "@novogent/api/schemas/menu";

import { SETTINGS_PLACES } from "../settings/sections.ts";
import { paletteCatalog } from "./catalog.ts";
import { PALETTE_PLACES } from "./places.ts";
import { prepareRankable, rankPrepared } from "./rank.ts";
import { PALETTE_SETTINGS, settingAt } from "./settings.ts";

/** A translation read from the catalogs' own files, which load without a build. */
async function words(language: "en" | "tr", key: string): Promise<string | undefined> {
  const [group = "", ...path] = key.split(".");
  const file = group.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  const home = import.meta.resolve("@novogent/i18n");
  const module = (await import(new URL(`./locales/${language}/${file}.ts`, home).href)) as Record<
    string,
    unknown
  >;
  let value: unknown = module[group];
  for (const part of path) value = (value as Record<string, unknown> | undefined)?.[part];
  return typeof value === "string" && value.trim() ? value : undefined;
}

async function entries(language: "en" | "tr") {
  const pages = await Promise.all(
    PALETTE_PLACES.map(async ({ page, label }) => ({
      id: page as string,
      title: (await words(language, label)) ?? "",
      keywords: (await words(language, `palette.pageWords.${page}`)) ?? "",
    })),
  );
  const settings = await Promise.all(
    PALETTE_SETTINGS.map(async ({ setting, label }) => ({
      id: setting as string,
      title: (await words(language, label)) ?? "",
      keywords: (await words(language, `palette.settingWords.${setting}`)) ?? "",
    })),
  );
  return { pages, settings };
}

test("every page of the menu and of Settings is found, and has a name and words in both languages", async () => {
  const pages = PALETTE_PLACES.map((place) => place.page as string);
  const addresses = PALETTE_PLACES.map((place) => place.to as string);
  for (const id of MENU_PAGES) assert.ok(pages.includes(`menu.${id}`), id);
  for (const { id, under } of SETTINGS_PLACES) {
    assert.ok(pages.includes(`section.${id}`), id);
    for (const path of under ?? []) assert.ok(addresses.includes(path), path);
  }
  for (const language of ["en", "tr"] as const) {
    const { pages: named, settings } = await entries(language);
    for (const { id, title, keywords } of [...named, ...settings]) {
      assert.ok(title, `${id} has no name in ${language}`);
      assert.ok(keywords, `${id} has no words in ${language}`);
    }
  }
});

test("the words a person uses find the right page or setting first", async () => {
  const expected = {
    en: { backup: "section.backups", budget: "menu.budget", board: "menu.board" },
    tr: { yedek: "section.backups", bütçe: "menu.budget", pano: "menu.board" },
  };
  for (const language of ["en", "tr"] as const) {
    const { pages, settings } = await entries(language);
    const first = (from: typeof pages, query: string) =>
      rankPrepared(prepareRankable(from), query)[0]?.entry.id;
    for (const [query, page] of Object.entries(expected[language]))
      assert.equal(first(pages, query), page, query);
    const quiet = language === "en" ? "quiet hours" : "sessiz saatler";
    assert.equal(first(pages, quiet), undefined, "no page stands above the setting");
    assert.equal(first(settings, quiet), "quietHours");
    const never = language === "en" ? "forbid" : "yasak";
    assert.equal(first(settings, never), "neverRules");
  }
});

test("a person without owner rights is offered no owner's page or setting", () => {
  const offered = paletteCatalog({
    bots: [],
    currentBotId: null,
    superadmin: false,
    canMake: false,
    canInvite: false,
    keyboard: true,
    lacks: ["bringOver"],
    theme: "system",
    language: "en",
    languages: ["en"],
  }).map((item) => item.id);
  for (const { page, needs } of PALETTE_PLACES)
    assert.equal(offered.includes(`page:${page}`), !needs && page !== "bringOver", page);
  for (const { setting, needs, wide } of PALETTE_SETTINGS)
    assert.equal(offered.includes(`setting:${setting}`), !needs && !wide, setting);
});

test("an address names a setting only by its page and its own element", () => {
  assert.equal(settingAt("/settings/profile", "settings-time-zone")?.setting, "timeZone");
  assert.equal(settingAt("/settings/security", "settings-time-zone"), null);
  assert.equal(settingAt("/settings/backups", "backups-off"), null);
});
