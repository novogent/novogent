import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { NovogentMark } from "@/components/novogent-mark";

/**
 * The frame of every page before the app: Novogent's mark over a centred title and line, then the
 * page's white card. `onBack` puts Back at the top, and `foot` stands under the card on the ground.
 */
export function SignInFrame({
  title,
  intro,
  alert = false,
  onBack,
  foot,
  bare = false,
  focusTitle = false,
  children,
}: {
  title: string;
  intro?: string | null;
  /** The title is news of a failure, said at once. */
  alert?: boolean;
  onBack?: () => void;
  foot?: ReactNode;
  /** Without the card, for a page with one button. */
  bare?: boolean;
  /** The step replaced another on the same page, so a reader starts at its title. */
  focusTitle?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusTitle) heading.current?.focus({ preventScroll: true });
  }, [focusTitle]);
  return (
    <main className="mx-auto flex min-h-pane w-full max-w-110 flex-col px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
      <div className="flex min-h-14 items-end pt-[env(safe-area-inset-top)]">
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
        ) : null}
      </div>
      <div className="flex flex-1 flex-col justify-center py-6 md:pb-14">
        <header
          role={alert ? "alert" : undefined}
          className="flex flex-col items-center text-center"
        >
          <span className="grid size-16 place-items-center rounded-2xl bg-elevated shadow-card">
            <NovogentMark className="size-10 text-ink" />
          </span>
          <h1
            ref={heading}
            tabIndex={-1}
            className="mt-5 font-heading text-large text-balance outline-none"
          >
            {title}
          </h1>
          {intro ? (
            <p className="mt-2 max-w-88 text-body text-balance text-ink-2">{intro}</p>
          ) : null}
        </header>
        {children ? (
          <div className={cn("mt-7", bare ? "mx-auto" : "card p-5")}>{children}</div>
        ) : null}
        {foot ? <div className="mt-6 space-y-6">{foot}</div> : null}
      </div>
    </main>
  );
}
