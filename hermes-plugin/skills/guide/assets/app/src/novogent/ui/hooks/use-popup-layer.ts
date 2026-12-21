// Novogent's own, copied from packages/ui/src/hooks/use-popup-layer.ts by `pnpm app-kit`.
import { createContext, useContext, type RefObject } from "react";

/**
 * The modal layer (a `<dialog>`) a menu or popover opens inside, which that layer provides: a modal
 * dialog makes the rest of the document inert, so a popup portaled to `body` from inside it could
 * not be pressed. Outside such a layer popups go to `body`.
 */
export const PopupLayer = createContext<RefObject<HTMLElement | null> | undefined>(undefined);

/** The modal layer around this component, for its popup's `Portal`. */
export const usePopupLayer = () => useContext(PopupLayer);
