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

/** Runs axe against the page as it rests, with the WCAG 2.2 AA rule set. */
export const scanAccessibility = (
  page: Page,
  options: AccessibilityOptions = {},
): Promise<AccessibilityViolation[]> => scanAtRest(page, () => scanOnce(page, options));

/**
 * Runs `scan` once the page rests, and again when it finds something: what fades in or out while
 * axe runs, such as a passing notice, is measured half drawn and may be gone by the end. A colour
 * the page rests at fails both times.
 */
export async function scanAtRest(
  page: Page,
  scan: () => Promise<AccessibilityViolation[]>,
): Promise<AccessibilityViolation[]> {
  await settleAnimations(page);
  const found = await scan();
  if (found.length === 0) return found;
  await settleAnimations(page);
  return scan();
}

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
  return [...violationsOf(await withoutDrivenLists(page, violations)), ...(await sideways(page))];
}

/**
 * WCAG 1.4.10, which axe has no rule for: a page scrolls in one direction only. What is wide keeps
 * a scroll of its own, so nothing makes the page itself slide under a finger.
 */
async function sideways(page: Page): Promise<AccessibilityViolation[]> {
  const found = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth - clientWidth <= 1) return null;
    const past = [...document.body.querySelectorAll("*")].find((element) => {
      const { left, right } = element.getBoundingClientRect();
      return right > clientWidth + 1 || left < -1;
    });
    return { by: scrollWidth - clientWidth, element: past?.outerHTML ?? "" };
  });
  if (!found) return [];
  return [
    {
      rule: "reflow",
      impact: "moderate",
      help: "The page must not scroll sideways",
      helpUrl: "https://www.w3.org/WAI/WCAG22/Understanding/reflow.html",
      targets: ["html"],
      summary: `The page is ${found.by} px wider than its window.`,
      element: found.element.replace(/\s+/g, " ").slice(0, 300),
    },
  ];
}

/**
 * axe lets a list scroll without a tab stop of its own only when a combobox names it. A box of
 * several lines cannot be a combobox, so the same holds here for a list that a focusable text box
 * names in `aria-controls` while `aria-activedescendant` names a choice in it that is in view.
 */
async function withoutDrivenLists(page: Page, violations: AxeViolations): Promise<AxeViolations> {
  const kept: AxeViolations = [];
  for (const violation of violations) {
    if (violation.id !== "scrollable-region-focusable") {
      kept.push(violation);
      continue;
    }
    const driven = await page.evaluate(
      (selectors) =>
        selectors.map((selector) => {
          const list = selector ? document.querySelector(selector) : null;
          if (!list?.id || list.getAttribute("role") !== "listbox") return false;
          const boxes = document.querySelectorAll(
            `:is(textarea, [role="textbox"][contenteditable="true"]):not([tabindex="-1"])[aria-controls~="${CSS.escape(list.id)}"]`,
          );
          return [...boxes].some((box) => {
            const id = box.getAttribute("aria-activedescendant");
            const choice = id ? document.getElementById(id) : null;
            if (!choice || !list.contains(choice)) return false;
            const [outer, inner] = [list.getBoundingClientRect(), choice.getBoundingClientRect()];
            return inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
          });
        }),
      violation.nodes.map(({ target }) =>
        target.length === 1 && typeof target[0] === "string" ? target[0] : null,
      ),
    );
    const nodes = violation.nodes.filter((_, index) => !driven[index]);
    if (nodes.length > 0) kept.push({ ...violation, nodes });
  }
  return kept;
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
