import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { EmptyState, LoadError } from "@/components/states";
import { isStaleCode, loadAgain, loadNewCode } from "@/lib/app-update";
import { onNetworkBack } from "@/lib/network";

/** An address no page has: say so and lead back in. */
export function NoPage() {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-[80dvh] flex-col justify-center">
      <h1 className="sr-only">{t("errors.noPage")}</h1>
      <EmptyState
        quiet
        title={t("errors.noPage")}
        action={
          <Link to="/" className={buttonVariants()}>
            {t("errors.noPageAction")}
          </Link>
        }
      >
        {t("errors.noPageBody")}
      </EmptyState>
    </main>
  );
}

/**
 * A page that failed to open, in the page's place. A page still running the version before an
 * update, whose code file the server no longer has, loads the new version at once; any other
 * failure, or one that stays after that load, offers to load the page again, and does so itself once
 * a lost network is back.
 */
export function RouteError({ error }: ErrorComponentProps) {
  const { t } = useTranslation();
  const stale = isStaleCode(error);
  const [updating, setUpdating] = useState(stale);
  useEffect(() => {
    if (stale && !loadNewCode()) setUpdating(false);
  }, [stale]);
  useEffect(() => {
    // Not `loadNewCode`, which holds a second load within a minute: each return of the network is a
    // reason of its own.
    return onNetworkBack(() => void loadAgain());
  }, []);
  return (
    <div className="mx-auto w-full max-w-120 px-4 py-10 compact:px-8">
      <LoadError
        message={t(updating ? "errors.pageUpdated" : "errors.page")}
        retry={t("errors.pageRetry")}
        onRetry={() => window.location.reload()}
      />
    </div>
  );
}
