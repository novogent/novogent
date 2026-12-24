import { welcomeFirst as first } from "@novogent/core/queries";
import type { QueryClient } from "@tanstack/react-query";

import { browserStorage } from "@/components/shell/browser";
import { orpc } from "@/utils/orpc";

/** Whether opening the home should go to the welcome instead. */
export const welcomeFirst = (queryClient: QueryClient): Promise<boolean> =>
  first(queryClient, orpc, browserStorage);
