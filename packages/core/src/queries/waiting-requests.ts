import { useQuery } from "@tanstack/react-query";

import { useAccessRequests, type AccessRequestsState } from "../messaging/index.ts";
import { useApi } from "./api.ts";

/**
 * People waiting to message a Bot from Telegram or WhatsApp, live. Only the superadmin decides who
 * gets in, so for anyone else the list stays empty and nothing is streamed. `botId` narrows it.
 */
export function useWaitingRequests(botId?: string): AccessRequestsState {
  const { client, orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return useAccessRequests({ client, enabled: access.data?.superadmin === true, botId });
}
