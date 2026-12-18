import { useSyncExternalStore } from "react";

// Whether the phone's menu is open, shared by the button in a tab page's bar and the drawer the
// frame mounts once.

let open = false;
const listeners = new Set<() => void>();

/** Opens or closes the phone's menu. */
export function setMenuOpen(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const listener of listeners) listener();
}

/** Whether the phone's menu is open. */
export function useMenuOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
}
