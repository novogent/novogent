import { useEffect, useState } from "react";

/** The open modal dialogs in the order they opened; only the newest one takes presses. */
function followModals(onNewest: (newest: HTMLDialogElement | null) => void): () => void {
  let open: HTMLDialogElement[] = [];
  const read = () => {
    const now = [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")];
    open = [
      ...open.filter((dialog) => now.includes(dialog)),
      ...now.filter((dialog) => !open.includes(dialog)),
    ];
    onNewest(open.at(-1) ?? null);
    // A dialog can leave the page without closing. That is followed only while one is open, because
    // a reply being written changes the page many times a second.
    removals.disconnect();
    if (open.length > 0) removals.observe(document.body, { childList: true, subtree: true });
  };
  const removals = new MutationObserver(() => {
    if (open.some((dialog) => !dialog.isConnected)) read();
  });
  const opens = new MutationObserver(read);
  opens.observe(document.body, { attributes: true, attributeFilter: ["open"], subtree: true });
  read();
  return () => {
    opens.disconnect();
    removals.disconnect();
  };
}

/**
 * The element toasts are drawn in. A modal dialog makes the rest of the page inert, so a toast
 * outside it can be neither pressed nor heard: this element moves into the newest open one, and back
 * to the page after it. As a popover it lies over the dialog and is not cut off by it.
 */
export function useToastLayer(): HTMLElement {
  const [layer] = useState(() => {
    const element = document.createElement("div");
    element.popover = "manual";
    element.dataset.toastLayer = "";
    element.className = "m-0 border-0 bg-transparent p-0";
    return element;
  });
  useEffect(() => {
    const leave = followModals((newest) => {
      const home = newest ?? document.body;
      if (layer.parentElement === home && layer.matches(":popover-open")) return;
      home.append(layer);
      layer.showPopover();
    });
    return () => {
      leave();
      layer.remove();
    };
  }, [layer]);
  return layer;
}
