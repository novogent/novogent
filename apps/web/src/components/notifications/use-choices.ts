import { useNoteChoices } from "@novogent/core/queries";

import { useDeviceNotifications } from "./device";

/** The person's notification choices and the changes to them, with how this browser stands. */
export function useNotificationChoices() {
  const local = useDeviceNotifications();
  return { local, ...useNoteChoices(local.device) };
}
