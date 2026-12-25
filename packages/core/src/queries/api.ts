import type { AppRouterClient } from "@novogent/api/routers/index";
import type { RouterUtils } from "@orpc/tanstack-query";
import { createContext, useContext } from "react";

import type { DraftStorage } from "../chat/drafts.ts";

/** One short message over the page, drawn by each app in its own way. */
export interface Notice {
  text: string;
  /** How it went; nothing is a plain message. */
  tone?: "success" | "error";
  /** One press that answers it, such as Undo. */
  action?: { label: string; onPress: () => void };
}

/** The open workspace as shared query hooks reach it. */
export interface Api {
  client: AppRouterClient;
  orpc: RouterUtils<AppRouterClient>;
  tell: (notice: Notice) => void;
  /** What this device keeps between visits; without it an unsent answer lasts as long as the app is open. */
  storage?: DraftStorage | null;
}

const ApiContext = createContext<Api | null>(null);

/** Gives the shared query hooks the open workspace. */
export const ApiProvider = ApiContext.Provider;

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error("useApi is used outside ApiProvider");
  return api;
}
