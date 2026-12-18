import { useAccessRequests, type AccessRequestsState } from "@novogent/core";
import { useQuery } from "@tanstack/react-query";

import { client, orpc } from "@/utils/orpc";

/**
 * People waiting to message a Bot from Telegram or WhatsApp, live. Only the superadmin decides who
 * gets in, so for anyone else the list stays empty and nothing is streamed. `botId` narrows it.
 */
export function useWaitingRequests(botId?: string): AccessRequestsState {
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return useAccessRequests({ client, enabled: access.data?.superadmin === true, botId });
}
