import type { PanelItem } from "@novogent/core/queries";
import type { MouseEvent } from "react";

export {
  panelApp,
  PanelFileContext,
  panelFileName,
  usePanelFile,
  type PanelApp,
  type PanelFile,
  type PanelItem,
} from "@novogent/core/queries";

/**
 * A plain click on a file's or an app's link opens it beside the chat; a modified or middle click keeps the
 * link's own behaviour (a new tab, the Files page).
 */
export function openBeside<Item extends PanelItem>(
  event: MouseEvent<HTMLAnchorElement>,
  open: ((item: Item) => void) | null,
  file: Item,
): void {
  if (!open || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open(file);
}
