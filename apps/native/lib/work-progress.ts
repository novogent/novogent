import { useTranslation } from "@novogent/i18n";
import { useEffect } from "react";

import { Progress } from "@/modules/progress";

import { useInFront } from "./device";
import { useKeptPush } from "./push-store";
import { useSession } from "./session";

/**
 * Tells the server that this phone shows the progress of long replies on its lock screen, or that
 * the person switched that off in Android's settings, each time the app comes to the front. The
 * server says nothing of them to a phone that never told it so.
 */
export function useWorkProgress(): void {
  const { client, workspace } = useSession();
  const { id } = workspace;
  const { device } = useKeptPush(id);
  const front = useInFront();
  const { t } = useTranslation();
  useEffect(() => {
    if (!Progress || !device || !front) return;
    Progress.keep(id, {
      device,
      channel: t("phone.progress.channel"),
      stopping: t("phone.progress.stopping"),
      failed: t("phone.progress.failed"),
    });
    // Tried again the next time the app comes to the front.
    client.notifications.setProgress({ device, shows: Progress.allowed() }).catch(() => undefined);
  }, [client, id, device, front, t]);
}
