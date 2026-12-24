import { welcomeFirst } from "@novogent/core/queries";
import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

import { useSession } from "@/lib/session";

import { welcomeGo } from "./setup";

/**
 * Opening the home of an installation that still waits for its model or its first Bot goes to the
 * welcome. The home stays usable while the server is asked.
 */
export function useWelcomeGate(): void {
  const queryClient = useQueryClient();
  const { orpc, storage } = useSession();
  useFocusEffect(
    useCallback(() => {
      let here = true;
      void welcomeFirst(queryClient, orpc, storage).then((first) => {
        if (first && here) welcomeGo("welcome");
      });
      return () => {
        here = false;
      };
    }, [queryClient, orpc, storage]),
  );
}
