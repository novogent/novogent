// Novogent's own, copied from packages/ui/src/hooks/use-dialog-container.ts by `pnpm app-kit`.
import { useCallback, useState } from "react";

/**
 * The `<dialog>` an anchor sits in, as a portal container for its popup. A modal dialog makes the
 * rest of the document inert, so a popup portaled to `body` from a sheet could not be clicked or
 * focused. Pass `ref` to the anchor and `container` to the popup's `Portal`.
 */
export function useDialogContainer() {
  const [container, setContainer] = useState<HTMLElement | undefined>(undefined);
  const ref = useCallback((node: HTMLElement | null) => {
    setContainer(node?.closest("dialog") ?? undefined);
  }, []);
  return { ref, container };
}
