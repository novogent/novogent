import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link, type LinkProps, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { MouseEvent } from "react";

/**
 * The step back to the page the person was on before this one, or null when this page is the
 * first the app opened in this tab (a link from outside, a notification, a new window).
 */
export function useHistoryBack(): (() => void) | null {
  const router = useRouter();
  return useCanGoBack() ? () => router.history.back() : null;
}

type BackTarget =
  | { destination: LinkProps; fallback?: never }
  | { fallback: LinkProps; destination?: never };

/** Back always opens `destination` when set. With `fallback` it follows history first. */
export function BackButton({
  destination,
  fallback,
  className,
}: BackTarget & { className?: string }) {
  const { t } = useTranslation();
  const back = useHistoryBack();
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Leave modified and middle clicks to the browser.
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!back || event.button !== 0 || modified) return;
    event.preventDefault();
    back();
  };
  return (
    <Link
      {...(destination ?? fallback)}
      replace
      onClick={destination ? undefined : onClick}
      data-back
      aria-label={t("common.back")}
      title={t("common.back")}
      className={cn(iconButtonVariants({ variant: "raised", size: "lg" }), "z-10", className)}
    >
      <ChevronLeft className="rtl:rotate-180" strokeWidth={2} aria-hidden />
    </Link>
  );
}
