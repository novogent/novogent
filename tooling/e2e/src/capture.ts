import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import {
  type Browser,
  type BrowserContextOptions,
  expect,
  type Page,
  type TestInfo,
} from "@playwright/test";

import {
  type AccessibilityOptions,
  type AccessibilityViolation,
  describeViolations,
  scanAccessibility,
  settleAnimations,
} from "./accessibility.ts";
import { type QuietOptions, waitForNetworkQuiet } from "./network.ts";
import { cacheDir } from "./paths.ts";
import { evidenceStamp, stampPng } from "./stamp.ts";

/** Widths AGENTS.md "UI completion" requires by default: desktop, tablet, phone. */
export const widths = [1280, 768, 390] as const;
export const themes = ["light", "dark"] as const;
export const languages = ["tr", "en"] as const;

export type Width = (typeof widths)[number];
export type Theme = (typeof themes)[number];
export type Language = (typeof languages)[number];

/** Viewport heights paired with each width: a laptop, a portrait tablet and a phone. */
const heights: Record<Width, number> = { 1280: 800, 768: 1024, 390: 844 };

/** The browser locale per language; the web app picks its language from `navigator.languages`. */
const locales: Record<Language, string> = { tr: "tr-TR", en: "en-US" };

/** The PNG text keyword the stamp is stored under. */
export const STAMP_KEYWORD = "novogent-evidence";

/** Set by `pnpm smoke --evidence`: every state is captured at each width, theme and language. */
export const evidenceRun = process.env.NOVOGENT_SMOKE_EVIDENCE === "1";

/** What an ordinary run checks a state at: a phone, in Turkish, still in both themes. */
const checkWidths: readonly Width[] = [390];
const checkLanguages: readonly Language[] = ["tr"];

export interface CaptureSidecar {
  readonly spec: string;
  readonly state: string;
  readonly url: string;
  readonly width: Width;
  readonly theme: Theme;
  readonly language: Language;
  readonly head: string;
  readonly dirtyPaths: number;
  readonly at: string;
  readonly image: string;
  readonly accessibility: readonly AccessibilityViolation[];
}

/** Drives a fresh page into the state to capture. It runs once per language and width. */
export type Reach = (page: Page, variant: { readonly language: Language }) => Promise<void>;

export interface CaptureOptions extends AccessibilityOptions, QuietOptions {}

/** Captures one named state at every width, theme and language; see `createCapture`. */
export type Capture = (state: string, reach: Reach, options?: CaptureOptions) => Promise<void>;

/**
 * The capture helper of one test. For each language it opens a context with
 * that browser locale; at each width it opens a page of that size, runs
 * `reach` so the page lays out as it would first render on such a screen, and
 * checks the app took the language; for each theme it switches the emulated
 * system preference, checks the app followed it and runs axe against WCAG 2.2
 * AA. An ordinary run does this at 390 px in Turkish only and writes no file;
 * an evidence run covers every width and language and writes a stamped
 * full-page PNG and a JSON sidecar under `.cache/smoke/evidence/<spec>/<state>/`.
 * A violation fails the test after every variant is checked, so one run
 * reports all of them.
 */
export function createCapture(
  browser: Browser,
  info: TestInfo,
  contextOptions: BrowserContextOptions,
): Capture {
  return async (state, reach, options = {}) => {
    const spec = basename(info.file).replace(/\.spec\.ts$/, "");
    const directory = resolve(cacheDir, "evidence", spec, state);
    if (evidenceRun) {
      rmSync(directory, { recursive: true, force: true });
      mkdirSync(directory, { recursive: true });
    }
    const stamp = evidenceStamp();
    const failures: string[] = [];
    let captured = 0;
    for (const language of evidenceRun ? languages : checkLanguages) {
      const context = await browser.newContext({
        ...contextOptions,
        locale: locales[language],
        colorScheme: "light",
      });
      try {
        for (const width of evidenceRun ? widths : checkWidths) {
          const page = await context.newPage();
          await page.setViewportSize({ width, height: heights[width] });
          await reach(page, { language });
          await expect(
            page.locator("html"),
            "the app takes its language from the browser",
          ).toHaveAttribute("lang", language);
          for (const theme of themes) {
            await page.emulateMedia({ colorScheme: theme });
            await expect(page.locator("html"), "the app follows the system theme").toHaveClass(
              new RegExp(`(^|\\s)${theme}(\\s|$)`),
            );
            await waitForNetworkQuiet(page, options);
            await settleAnimations(page);
            const name = `${language}-${theme}-${width}`;
            const stamped = {
              spec,
              state,
              url: page.url(),
              width,
              theme,
              language,
              head: stamp.head,
              dirtyPaths: stamp.dirtyPaths,
              at: new Date().toISOString(),
            };
            if (evidenceRun) {
              const png = await page.screenshot({ fullPage: true, animations: "disabled" });
              writeFileSync(
                resolve(directory, `${name}.png`),
                stampPng(png, STAMP_KEYWORD, JSON.stringify(stamped)),
              );
            }
            const accessibility = await scanAccessibility(page, options);
            if (evidenceRun) {
              const sidecar: CaptureSidecar = { ...stamped, image: `${name}.png`, accessibility };
              writeFileSync(
                resolve(directory, `${name}.json`),
                `${JSON.stringify(sidecar, null, 2)}\n`,
              );
            }
            captured += 1;
            if (accessibility.length > 0)
              failures.push(`${state} ${name}:\n${describeViolations(accessibility)}`);
          }
          // Some loading states hold a route open on purpose. Retire handlers after the last
          // assertion so closing this context cannot fail the next page's requests.
          await page.unrouteAll({ behavior: "ignoreErrors" });
          await page.close();
        }
      } finally {
        await context.close();
      }
    }
    await info.attach(`${state} evidence`, {
      body: JSON.stringify({
        evidence: evidenceRun,
        ...(evidenceRun ? { directory } : {}),
        checked: captured,
        ...stamp,
      }),
      contentType: "application/json",
    });
    expect
      .soft(failures.length, `WCAG 2.2 AA violations in ${state}\n${failures.join("\n")}`)
      .toBe(0);
  };
}

/**
 * Names a state the spec cannot reach on the smoke stack, with the reason, in
 * the test's annotations and so in the run report (AGENTS.md "UI completion").
 */
export function unreached(info: TestInfo, state: string, reason: string): void {
  info.annotations.push({ type: "unreached", description: `${state}: ${reason}` });
}
