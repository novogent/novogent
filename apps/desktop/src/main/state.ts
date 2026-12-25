import type { Rectangle } from "electron";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { languages } from "@novogent/i18n";
import { z } from "zod";

import { isLockAfter, type LockAfter } from "../shared/channels.ts";
import { isAllowedOrigin } from "@novogent/core/server-address";

const boundsSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().min(200).max(20_000),
  height: z.number().int().min(200).max(20_000),
  maximized: z.boolean(),
});
export type WindowBounds = z.infer<typeof boundsSchema>;

/** A company's id names its session partition, so each company's sign-in and storage stay apart. */
const companyIdSchema = z.uuid();

/**
 * What following a company without its page needs: when the person last read each Bot Chat on this
 * device, by Bot id, and the language of the company's page.
 */
const followSchema = z.object({
  seen: z.record(z.string().max(200), z.number()),
  language: z.enum(languages).optional().catch(undefined),
});
export type Follow = z.infer<typeof followSchema>;

/** What a company's page may record with once the person allows it. */
export const CAPTURES = ["microphone", "camera"] as const;
export type Capture = (typeof CAPTURES)[number];

/**
 * One company's Novogent in the app: its address, where its window was, and whether it is the
 * Novogent installed on this computer, whose address follows the installation (`followLocal`).
 */
const companySchema = z.object({
  id: companyIdSchema,
  server: z.string().refine(isAllowedOrigin),
  window: boundsSchema.optional().catch(undefined),
  local: z.literal(true).optional().catch(undefined),
  /** Absent until its page first reports it, so the page loads at start as it did before. */
  follow: followSchema.optional().catch(undefined),
  /** The capture devices the person allowed this address; a refusal is never kept. */
  capture: z.array(z.enum(CAPTURES)).optional().catch(undefined),
});
export type Company = z.infer<typeof companySchema>;

/** A company that no longer reads is dropped alone; an id or an address counts once. */
const companiesSchema = z
  .array(z.unknown())
  .catch([])
  .transform((entries) => {
    const kept: Company[] = [];
    for (const entry of entries) {
      const company = companySchema.safeParse(entry);
      if (!company.success) continue;
      const { id, server } = company.data;
      if (kept.some((other) => other.id === id || other.server === server)) continue;
      kept.push(company.data);
    }
    return kept;
  });

/**
 * What the shell keeps between launches, in `desktop.json` in the app's data folder: every
 * company's Novogent the person added, the one last in front, and that company's language for the
 * menus at the next start, whether the app restarts into an update that this computer's Novogent
 * follows, and when the app locks. No message content is stored. A field that no longer reads is dropped alone.
 */
const settingsSchema = z.object({
  companies: companiesSchema,
  front: companyIdSchema.optional().catch(undefined),
  language: z.enum(languages).optional().catch(undefined),
  updateLocal: z.literal(true).optional().catch(undefined),
  /** Absent while the app does not lock. */
  lockAfter: z.custom<LockAfter>(isLockAfter).optional().catch(undefined),
  /** A Mac asked for the screen once, after the app said what for. */
  screenAsked: z.literal(true).optional().catch(undefined),
});
export type Settings = z.infer<typeof settingsSchema>;

export interface SettingsStore {
  read(): Settings;
  update(patch: Partial<Settings>): Settings;
}

/**
 * Reads the file once and writes it whole on each change, through a temporary file so a crash
 * mid-write never leaves half a file. A file that does not parse starts the shell afresh.
 */
export function settingsStore(file: string, warn: (message: string) => void): SettingsStore {
  let current: Settings | null = null;
  const read = (): Settings => {
    if (current) return current;
    try {
      const parsed = settingsSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
      current = parsed.success ? parsed.data : settingsSchema.parse({});
    } catch {
      current = settingsSchema.parse({});
    }
    return current;
  };
  return {
    read,
    update(patch) {
      const next = settingsSchema.parse({ ...read(), ...patch });
      current = next;
      try {
        mkdirSync(dirname(file), { recursive: true });
        const temporary = `${file}.tmp`;
        writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
        renameSync(temporary, file);
      } catch (error) {
        warn(`Novogent could not save ${file}: ${error instanceof Error ? error.message : error}`);
      }
      return next;
    },
  };
}

/** How far a window opened from another sits down and right of it. */
const BESIDE_STEP = 32;

/**
 * The place of a window opened from the window at `bounds`: one step down and right of it, as a
 * new window opens, and narrower or shorter where that step would run off `area`, so it never
 * covers the other exactly, even when that one fills the screen.
 */
export function besideBounds(
  bounds: WindowBounds,
  area: { x: number; y: number; width: number; height: number },
  least: { width: number; height: number },
): WindowBounds {
  const x = bounds.x + BESIDE_STEP;
  const y = bounds.y + BESIDE_STEP;
  return {
    x,
    y,
    width: Math.max(Math.min(bounds.width, area.x + area.width - x), least.width),
    height: Math.max(Math.min(bounds.height, area.y + area.height - y), least.height),
    maximized: false,
  };
}

/** Saved bounds, if at least a corner of them is still on a screen (one may be unplugged). */
export function onScreen(
  bounds: WindowBounds,
  areas: readonly { x: number; y: number; width: number; height: number }[],
): boolean {
  return areas.some((area) => {
    const width =
      Math.min(area.x + area.width, bounds.x + bounds.width) - Math.max(area.x, bounds.x);
    const height =
      Math.min(area.y + area.height, bounds.y + bounds.height) - Math.max(area.y, bounds.y);
    return width >= 120 && height >= 80;
  });
}

export const PANEL_WIDTH = 340;
/** Between the menu bar and its panel, and between the panel and the screen's edges. */
const PANEL_GAP = 6;

/** Where the menu bar's panel stands: centred under the icon, inside its screen, no higher than fits. */
export function panelBounds(icon: Rectangle, height: number, area: Rectangle): Rectangle {
  const y = Math.max(icon.y + icon.height, area.y) + PANEL_GAP;
  const x = Math.round(icon.x + icon.width / 2 - PANEL_WIDTH / 2);
  return {
    x: Math.max(area.x + PANEL_GAP, Math.min(x, area.x + area.width - PANEL_WIDTH - PANEL_GAP)),
    y,
    width: PANEL_WIDTH,
    height: Math.min(height, area.y + area.height - y - PANEL_GAP),
  };
}
