import { useTranslation } from "@novogent/i18n";
import { PopupLayer } from "@novogent/ui/hooks/use-popup-layer";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { useBackdropPress } from "@/lib/backdrop-press";

import { setMenuOpen, useMenuOpen } from "./menu-state";
import { Rail } from "./rail";

/**
 * The phone's menu: the wide frame's rail, open and naming every page, in a drawer from the start
 * edge, so whatever the rail reaches is a press away under 900 px too. A modal `<dialog>`: the page
 * behind is inert, Esc or a press on the scrim closes it, and so does following any link in it.
 */
export function MenuDrawer() {
  const { t } = useTranslation();
  const open = useMenuOpen();
  const ref = useRef<HTMLDialogElement>(null);
  const path = useRouterState({ select: (state) => state.location.href });
  const backdrop = useBackdropPress<HTMLDialogElement>(() => setMenuOpen(false));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  // Another page, however it was reached, and a frame that widens past 900 px both close it.
  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => () => setMenuOpen(false), []);

  return (
    <dialog
      ref={ref}
      data-menu-drawer
      aria-label={t("shell.menu.title")}
      onClose={(event) => {
        // A sheet opened inside the drawer also reports its close here.
        if (event.target === event.currentTarget) setMenuOpen(false);
      }}
      {...backdrop}
      onClickCapture={(event) => {
        if (event.target instanceof Element && event.target.closest("a[href]")) setMenuOpen(false);
      }}
      className="m-0 h-dvh max-h-none w-[calc(min(18rem,85vw)+env(safe-area-inset-left))] max-w-none overflow-hidden rounded-e-3xl border-0 bg-frame p-0 pt-(--ng-inset-top) pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ink shadow-float outline-none backdrop:bg-scrim open:animate-menu"
    >
      <PopupLayer.Provider value={ref}>{open ? <Rail place="drawer" /> : null}</PopupLayer.Provider>
    </dialog>
  );
}
