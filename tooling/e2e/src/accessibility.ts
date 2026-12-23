import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** axe rule tags for WCAG 2.2 level AA, which includes the 2.0 and 2.1 A and AA rules. */
export const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

export interface AccessibilityOptions {
  /**
   * Selectors left out of the scan. Only for third-party embeds Novogent does
   * not render; never for Novogent's own markup.
   */
  readonly exclude?: readonly string[];
}

export interface AccessibilityViolation {
  readonly rule: string;
  readonly impact: string;
  readonly help: string;
  readonly helpUrl: string;
  readonly targets: readonly string[];
  /** axe's account of the first failing element, such as the measured contrast ratio. */
  readonly summary: string;
  /** The first failing element's markup, cut short: a class selector alone rarely names it. */
  readonly element: string;
}

/** An open modal overlay: a dialog or a menu opened over an inert page. */
const MODAL_SELECTOR =
  '[role="dialog"][data-state="open"], [role="dialog"][aria-modal="true"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"]';

/** An open popover: the page beside it stays usable, but not the parts of controls it covers. */
const POPOVER_SELECTOR = '[data-slot="popover-content"][data-open]';

/** Rules measured inside an open overlay only; see `scanAccessibility`. */
const OVERLAY_RULES = ["color-contrast", "target-size"];

/**
 * Runs axe against the page as it rests, with the WCAG 2.2 AA rule set. Something can start
 * animating while axe runs, such as the notification offer that pops in after a Bot's reply lands,
 * and axe then measures it mid-fade: the page settles and is scanned again, so a colour it rests at
 * still fails.
 */
export async function scanAccessibility(
  page: Page,
  options: AccessibilityOptions = {},
): Promise<AccessibilityViolation[]> {
  await settleAnimations(page);
  const since = await timelineNow(page);
  const found = await scanOnce(page, options);
  if (found.length === 0) return found;
  const startedDuring = await page.evaluate(
    (from) =>
      document
        .getAnimations()
        .some((animation) => animation.startTime === null || Number(animation.startTime) > from),
    since,
  );
  if (!startedDuring) return found;
  await settleAnimations(page);
  return scanOnce(page, options);
}

/** The document timeline's time, in ms; an animation's start time is on the same clock. */
const timelineNow = (page: Page) => page.evaluate(() => Number(document.timeline.currentTime ?? 0));

/**
 * Waits up to 5 s for every finite animation to end: a shot or a contrast scan
 * taken mid-fade measures a colour the page never rests at.
 */
export async function settleAnimations(page: Page): Promise<void> {
  await page
    .waitForFunction(
      () =>
        document
          .getAnimations()
          .every(
            (animation) =>
              animation.playState !== "running" ||
              animation.effect?.getTiming().iterations === Infinity,
          ),
      undefined,
      { timeout: 5_000 },
    )
    .catch(() => undefined);
}

async function scanOnce(
  page: Page,
  options: AccessibilityOptions,
): Promise<AccessibilityViolation[]> {
  const scan = (configure: (builder: AxeBuilder) => AxeBuilder) => {
    // Beside an open menu Base UI keeps hidden spans that hand focus on the moment they get it, so
    // nobody ever rests on one; axe cannot tell and reports them as hidden controls.
    let builder = configure(new AxeBuilder({ page })).exclude("[data-base-ui-focus-guard]");
    for (const selector of options.exclude ?? []) builder = builder.exclude(selector);
    return builder.analyze();
  };
  /*
    Under an open modal the page behind it is an inactive component, which WCAG
    1.4.3 exempts from contrast, and its controls cannot be activated, so a
    target the overlay half covers is not a 2.5.8 target either. Both rules run
    inside the modal only while one is open; every other rule runs page-wide.
  */
  const modal = (await page.locator(MODAL_SELECTOR).count()) > 0;
  const violations = modal
    ? [
        ...(await scan((b) => b.withTags([...wcagTags]).disableRules(OVERLAY_RULES))).violations,
        ...(await scan((b) => b.include(MODAL_SELECTOR).withRules(OVERLAY_RULES))).violations,
      ]
    : (await page.locator(POPOVER_SELECTOR).count()) > 0
      ? [
          // A press on a control the popover half covers only closes it, so its size counts while
          // the popover is closed. Contrast still counts everywhere.
          ...(await scan((b) => b.withTags([...wcagTags]).disableRules(["target-size"])))
            .violations,
          ...(await scan((b) => b.include(POPOVER_SELECTOR).withRules(["target-size"]))).violations,
        ]
      : (await scan((b) => b.withTags([...wcagTags]))).violations;
  return violationsOf(violations);
}

type AxeViolations = Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"];

/** axe's violations in the shape a failure message and an evidence sidecar carry. */
export function violationsOf(violations: AxeViolations): AccessibilityViolation[] {
  return violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact ?? "unknown",
    help: violation.help,
    helpUrl: violation.helpUrl,
    targets: violation.nodes.map((node) => node.target.join(" ")),
    summary: (violation.nodes[0]?.failureSummary ?? "").replace(/\s+/g, " ").trim(),
    element: (violation.nodes[0]?.html ?? "").replace(/\s+/g, " ").slice(0, 300),
  }));
}

/** One line per violated rule, for a failure message. */
export function describeViolations(violations: readonly AccessibilityViolation[]): string {
  return violations
    .map(
      (violation) =>
        `${violation.rule} (${violation.impact}): ${violation.help}; ${violation.targets.length} element(s), first ${violation.targets[0] ?? "unknown"} ${violation.element}: ${violation.summary}`,
    )
    .join("\n");
}
