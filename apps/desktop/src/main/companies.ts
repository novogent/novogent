import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { isPicture } from "@novogent/api/schemas/picture";
import { BOT_HUES } from "@novogent/tokens";

import type { CompanyLook } from "../shared/channels.ts";
import { hostOf } from "./server-address.ts";
import type { Company, Settings } from "./state.ts";

/*
 * One Novogent server is one company, so a person who works for several companies adds each one's
 * address. Every company keeps its own session partition (cookies, storage, cache): a sign-in to
 * one never reaches another, even when two servers share a host and differ only in port, where
 * cookies alone would mix.
 */

const PARTITION_PREFIX = "company-";

/** The persistent session partition a company's window and its sign-in windows use. */
export function partitionOf(id: string): string {
  return `persist:${PARTITION_PREFIX}${id}`;
}

/** The list with `server` stored for `id`: a new company goes last, a known one keeps its place. */
export function withCompany(list: readonly Company[], id: string, server: string): Company[] {
  return list.some((company) => company.id === id)
    ? list.map((company) => (company.id === id ? { ...company, server } : company))
    : [...list, { id, server }];
}

/** The list with `id` as this computer's Novogent, the one company marked so. */
export function markLocal(list: readonly Company[], id: string): Company[] {
  return list.map(({ local: _local, ...company }) =>
    company.id === id ? { ...company, local: true as const } : company,
  );
}

/**
 * The list with this computer's Novogent at `server`, where its installation answers now: a
 * reinstall can move its port and a new way in its address. Unchanged while another company of
 * the app is already at that address.
 */
export function followLocal(list: readonly Company[], server: string): readonly Company[] {
  if (list.some((company) => !company.local && company.server === server)) return list;
  if (!list.some((company) => company.local && company.server !== server)) return list;
  return list.map((company) => (company.local ? { ...company, server } : company));
}

export function withoutCompany(list: readonly Company[], id: string): Company[] {
  return list.filter((company) => company.id !== id);
}

/** The company in front: the one last used, else the first added; null before the first. */
export function frontCompany(settings: Settings): Company | null {
  const { companies, front } = settings;
  return companies.find((company) => company.id === front) ?? companies[0] ?? null;
}

/**
 * How a company is named and looks as its page reports it: a name of at most 80 characters or null,
 * a palette hue, a lowercase `#rrggbb` or null, and a logo the server would take (`isPicture`) or
 * null, since every company page draws it.
 */
export function isCompanyLook(value: unknown): value is CompanyLook {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    (value.name === null ||
      (typeof value.name === "string" &&
        value.name.trim().length > 0 &&
        value.name.length <= 80)) &&
    "hue" in value &&
    typeof value.hue === "number" &&
    (BOT_HUES as readonly number[]).includes(value.hue) &&
    "colour" in value &&
    (value.colour === null ||
      (typeof value.colour === "string" && /^#[0-9a-f]{6}$/.test(value.colour))) &&
    "logo" in value &&
    (value.logo === null || (typeof value.logo === "string" && isPicture(value.logo)))
  );
}

/** How menus, the tray and notes name a company: the host the person typed and recognises. */
export function companyLabel(company: Company): string {
  return hostOf(company.server);
}

/**
 * Removes the stored sessions of companies no longer in the app (one removed, or an address page
 * closed before it connected). It runs before any of those sessions opens, so no file is in use.
 */
export function removeStrayPartitions(userData: string, known: readonly string[]): void {
  const root = join(userData, "Partitions");
  let names: string[];
  try {
    names = readdirSync(root);
  } catch {
    return;
  }
  const keep = new Set(known.map((id) => `${PARTITION_PREFIX}${id}`.toLowerCase()));
  for (const name of names) {
    const lower = name.toLowerCase();
    if (!/^company-[0-9a-f-]{36}$/.test(lower) || keep.has(lower)) continue;
    rmSync(join(root, name), { recursive: true, force: true });
  }
}
