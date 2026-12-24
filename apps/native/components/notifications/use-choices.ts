import { useNoteChoices } from "@novogent/core/queries";

import { usePhonePush } from "@/lib/push";
import { useKeptPush } from "@/lib/push-store";
import { useSession } from "@/lib/session";

/** The person's notification choices and the changes to them, with how this phone stands. */
export function useNotificationChoices() {
  const push = usePhonePush();
  const { device } = useKeptPush(useSession().workspace.id);
  return { push, device, ...useNoteChoices(device) };
}
