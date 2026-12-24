import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

import "./onboarding.css";

/**
 * The frame every welcome step shares, so moving through the flow changes only the content: one
 * 480 px column, a centred title and line, Back in the top left where the flow has a page to go
 * back to, and Skip in the top right whenever a step can be skipped. The title takes focus on
 * arrival, so a screen reader starts with the question.
 */
export function StepFrame({
  title,
  body,
  onSkip,
  onBack,
  status,
  children,
}: {
  title: ReactNode;
  body: ReactNode;
  onSkip?: () => void;
  onBack?: () => void;
  /** A line under the header that changes in place (a check running, what went wrong). */
  status?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <main className="relative mx-auto flex min-h-pane w-full max-w-120 flex-col px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
      <div className="flex h-14 items-center justify-between pt-[env(safe-area-inset-top)]">
        {onBack ? (
          <IconButton
            variant="raised"
            name="back"
            data-back
            label={t("common.back")}
            onClick={onBack}
          >
            <ChevronLeft strokeWidth={2} aria-hidden />
          </IconButton>
        ) : (
          <span />
        )}
        {onSkip ? (
          <Button variant="quiet" name="skip" onClick={onSkip} className="-me-4">
            {t("onboarding.skip")}
          </Button>
        ) : null}
      </div>
      <header className="pt-4 pb-7 text-center md:pt-10">
        <h1
          ref={heading}
          tabIndex={-1}
          className="ng-onboarding-rise font-heading text-large text-balance outline-none"
        >
          {title}
        </h1>
        <p
          className="ng-onboarding-rise mx-auto mt-2 max-w-96 text-body text-balance text-ink-2"
          style={{ "--delay": "50ms" } as CSSProperties}
        >
          {body}
        </p>
        {status}
      </header>
      {children}
    </main>
  );
}

/** Two ripples and a glow around a face that just arrived; none under reduced motion. */
export function Bloom({ delay = 0 }: { delay?: number }) {
  const at = (ms: number) => ({ "--delay": `${delay + ms}ms` }) as CSSProperties;
  return (
    <span aria-hidden className="ng-onboarding-bloom pointer-events-none absolute inset-0">
      <span
        className="ng-onboarding-bloom-ring absolute inset-0 rounded-full ring-2 ring-accent"
        style={at(0)}
      />
      <span
        className="ng-onboarding-bloom-ring absolute inset-0 rounded-full ring-2 ring-accent"
        style={at(240)}
      />
    </span>
  );
}
