import { useLayoutEffect, type RefObject } from "react";

/**
 * What focus goes back to: the element that had it, or, for an item of a menu, which leaves the
 * page with its menu, the button that opened the menu (the one outside any menu, past submenus).
 */
function openerOf(active: Element | null): HTMLElement | null {
  if (!(active instanceof HTMLElement)) return null;
  if (!active.closest('[role="menu"]')) return active;
  const triggers = document.querySelectorAll<HTMLElement>(
    '[aria-haspopup="menu"][aria-expanded="true"]',
  );
  return [...triggers].find((trigger) => !trigger.closest('[role="menu"]')) ?? null;
}

/**
 * Shows the dialog modally while the component that holds it is mounted, then gives focus back to
 * what opened it: taking a modal dialog out of the page does not, as closing it does.
 */
export function useModalWhileMounted(ref: RefObject<HTMLDialogElement | null>) {
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = openerOf(document.activeElement);
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref]);
}
