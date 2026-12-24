import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { changeCached } from "@novogent/core/queries";

/**
 * Changes an item of a cached list at once and sends the change; a refusal puts the old state back
 * and offers to try again. Returns the names whose change is on its way.
 */
export function useSwitching<T extends { name: string }>(options: {
  queryKey: QueryKey;
  /** Sends the item as the person wants it. */
  send: (next: T) => Promise<unknown>;
  failed: (item: T) => string;
  retry: string;
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  const put = (next: T) =>
    changeCached<T[]>(queryClient, options.queryKey, (list) =>
      list.map((item) => (item.name === next.name ? next : item)),
    );

  const change = async (item: T, next: T): Promise<void> => {
    setPending((names) => new Set(names).add(item.name));
    await put(next);
    try {
      await options.send(next);
    } catch {
      await put(item);
      toast.error(options.failed(item), {
        action: { label: options.retry, onClick: () => void change(item, next) },
      });
    } finally {
      setPending((names) => {
        const left = new Set(names);
        left.delete(item.name);
        return left;
      });
      void queryClient.invalidateQueries({ queryKey: options.queryKey });
    }
  };

  return { pending, change };
}
