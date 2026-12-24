import type { PageFindings, PageProof } from "@novogent/api/schemas/pages";
import { useCallback, useEffect, useEffectEvent, useState } from "react";

import { followLive } from "../index.ts";
import { useApi } from "./api.ts";

/** A page a Bot wants checked, which this app took. */
export interface TakenProof {
  id: string;
  proof: PageProof;
}

/**
 * The pages Bots check before they send a reply (the plugin's `check_reply`): only the chat's own
 * frame shows how a page comes out, and the server has none. The server names a page only to the
 * apps of the person who started the Bot's turn; the first of them to ask draws it out of sight and
 * answers with figures (ADR-025). `ready` resolves once this app can draw, or to false to leave the
 * page to another.
 */
export function usePageProofs(ready: () => Promise<boolean>): {
  taken: TakenProof[];
  done: (id: string, findings: PageFindings[]) => void;
} {
  const { client } = useApi();
  const [taken, setTaken] = useState<TakenProof[]>([]);
  const isReady = useEffectEvent(ready);

  useEffect(() => {
    let left = false;
    const take = async (id: string) => {
      if (!(await isReady()) || left) return;
      const proof = await client.pages.proof({ id });
      if (proof && !left) setTaken((now) => [...now, { id, proof }]);
    };
    const leave = followLive(client, (signal) => {
      // A page nobody draws in time is the Bot's to send unchecked, and the server tells it so.
      if (signal.type === "proof") take(signal.id).catch(() => undefined);
    });
    return () => {
      left = true;
      leave();
    };
  }, [client]);

  const done = useCallback(
    (id: string, findings: PageFindings[]) => {
      setTaken((now) => now.filter((each) => each.id !== id));
      client.pages.proved({ id, findings }).catch(() => undefined);
    },
    [client],
  );
  return { taken, done };
}
