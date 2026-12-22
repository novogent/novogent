import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useSyncExternalStore } from "react";

/** A round button on the rail's black outside its rows; the caller gives its size. */
export const RAIL_CONTROL =
  "pressable grid place-items-center rounded-full text-ink-2 hover:bg-fill-2 hover:text-ink disabled:pointer-events-none disabled:opacity-50 pointer-coarse:size-11";

// The Navigation API (Chromium: the web in Chrome and the desktop app); the DOM types declare it on
// every window, but other engines leave it undefined.
const navigationApi = (): Navigation | undefined =>
  "navigation" in window ? window.navigation : undefined;

const subscribeEntries = (onChange: () => void) => {
  const navigation = navigationApi();
  navigation?.addEventListener("currententrychange", onChange);
  return () => navigation?.removeEventListener("currententrychange", onChange);
};

/**
 * Whether a page lies ahead in this tab's history. Without the Navigation API nothing says, so
 * Forward stays pressable.
 */
function useCanGoForward(): boolean {
  return useSyncExternalStore(subscribeEntries, () => navigationApi()?.canGoForward ?? true);
}

/**
 * Back and forward through the pages, after the fold button on the frame's first row, each disabled
 * when there is nowhere to go; where that row has no room for them the folded rail holds them as a
 * pair of 24 px buttons, one over the other under a finger. The desktop app and an installed web app have no browser
 * controls, so these are the only way back there.
 */
export function HistoryButtons({
  folded = false,
  className,
}: {
  folded?: boolean;
  className?: string | undefined;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const canGoForward = useCanGoForward();
  const size = folded ? "size-6" : "size-7.5";
  const icon = folded ? "size-4" : "size-4.5";
  return (
    <div
      data-history
      className={cn(
        "flex flex-none items-center",
        folded ? "justify-center pointer-coarse:flex-col" : "gap-0.5",
        className,
      )}
    >
      <button
        type="button"
        aria-label={t("shell.list.back")}
        title={t("shell.list.back")}
        disabled={!canGoBack}
        onClick={() => router.history.back()}
        className={cn(RAIL_CONTROL, size)}
      >
        <ArrowLeft className={icon} strokeWidth={1.85} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={t("shell.list.forward")}
        title={t("shell.list.forward")}
        disabled={!canGoForward}
        onClick={() => router.history.forward()}
        className={cn(RAIL_CONTROL, size)}
      >
        <ArrowRight className={icon} strokeWidth={1.85} aria-hidden />
      </button>
    </div>
  );
}
