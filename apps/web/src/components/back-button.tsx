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

/**
 * Every page's Back: a white disc with a chevron, named Back. It returns to the page before this one; on a
 * page the app opened first it goes to `fallback`, the page this one sits under, in place of this
 * one, so that page's own Back leads further up instead of here again.
 */
export function BackButton({ fallback, className }: { fallback: LinkProps; className?: string }) {
  const { t } = useTranslation();
  const back = useHistoryBack();
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // A modified or middle click keeps the link's own meaning: the fallback in a new tab.
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!back || event.button !== 0 || modified) return;
    event.preventDefault();
    back();
  };
  return (
    <Link
      {...fallback}
      replace
      onClick={onClick}
      data-back
      aria-label={t("common.back")}
      title={t("common.back")}
      className={cn(iconButtonVariants({ variant: "raised", size: "lg" }), "z-10", className)}
    >
      <ChevronLeft className="rtl:rotate-180" strokeWidth={2} aria-hidden />
    </Link>
  );
}
