import { useTranslation } from "@novogent/i18n";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { LoadError } from "@/components/states";
import { isStaleCode, loadNewCode } from "@/lib/app-update";

/**
 * A page that failed to open, in the page's place. A page still running the version before an
 * update, whose code file the server no longer has, loads the new version at once; any other
 * failure, or one that stays after that load, offers to load the page again.
 */
export function RouteError({ error }: ErrorComponentProps) {
  const { t } = useTranslation();
  const stale = isStaleCode(error);
  const [updating, setUpdating] = useState(stale);
  useEffect(() => {
    if (stale && !loadNewCode()) setUpdating(false);
  }, [stale]);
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
