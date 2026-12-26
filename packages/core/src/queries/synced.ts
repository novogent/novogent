import { useEffect, useRef } from "react";

import { settleChoice } from "../settings/index.ts";

/** One choice kept in the account and on the device, settled by `settleChoice` whenever they differ. */
export function useSynced<T extends string>(
  loaded: boolean,
  account: T | null,
  device: T,
  how: { apply: (value: T) => void; save: (value: T) => void; adopt?: () => boolean },
): void {
  const latest = useRef(how);
  latest.current = how;
  const visit = useRef(device);
  const agreed = useRef<{ account: T | null; device: T } | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const before = agreed.current;
    agreed.current = { account, device };
    if (account === null && (latest.current.adopt?.() ?? true)) {
      latest.current.save(device);
      return;
    }
    const settled = settleChoice(account, device, before, visit.current);
    if (settled === "save") latest.current.save(device);
    if (settled === "apply" && account !== null) latest.current.apply(account);
  }, [loaded, account, device]);
}
