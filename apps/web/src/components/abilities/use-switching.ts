import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { changeCached } from "@/lib/change-cached";

interface Switchable {
  name: string;
  on: boolean;
}

/**
 * Flips an item of a cached list at once and sends the change; a refusal puts the old state back
 * and offers to try again. Returns the names whose change is on its way.
 */
export function useSwitching<T extends Switchable>(options: {
  queryKey: QueryKey;
  send: (name: string, on: boolean) => Promise<unknown>;
  failed: (item: T) => string;
  retry: string;
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  const setOn = (name: string, on: boolean) =>
    changeCached<T[]>(queryClient, options.queryKey, (list) =>
      list.map((item) => (item.name === name ? { ...item, on } : item)),
    );

  const toggle = async (item: T, on: boolean): Promise<void> => {
    setPending((names) => new Set(names).add(item.name));
    await setOn(item.name, on);
    try {
      await options.send(item.name, on);
    } catch {
      await setOn(item.name, !on);
      toast.error(options.failed(item), {
        action: { label: options.retry, onClick: () => void toggle(item, on) },
      });
    } finally {
      setPending((names) => {
        const next = new Set(names);
        next.delete(item.name);
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: options.queryKey });
    }
  };

  return { pending, toggle };
}
