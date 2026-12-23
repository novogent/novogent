import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { AppWindow, Menu, Pin } from "lucide-react";
import { useState } from "react";

import { asideWindow } from "@/lib/desktop";
import { useTitleBar } from "@/lib/title-bar";

import { useWindowName } from "./company-switcher";

const bridge = typeof window === "undefined" ? undefined : window.novogentDesktop;
/** A Mac keeps the application menu at the top of its screen; Windows and Linux get a button. */
const menuButton = bridge !== undefined && bridge.platform !== "mac";

/**
 * The application menu's button in the desktop app's title bar on Windows and Linux, where the
 * window shows no menu bar: the shell opens its native menu under it. Nothing elsewhere.
 */
export function WindowMenuButton({ className }: { className?: string }) {
  const { t } = useTranslation();
  if (!menuButton) return null;
  return (
    <button
      type="button"
      data-window-menu
      aria-label={t("shell.windowMenu")}
      title={t("shell.windowMenu")}
      aria-haspopup="menu"
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        bridge?.showMenu({ x: box.left, y: box.bottom });
      }}
      className={cn(
        "pressable grid size-8 flex-none place-items-center rounded-lg text-ink-2 hover:bg-fill-2 hover:text-ink",
        className,
      )}
    >
      <Menu className="size-4" strokeWidth={2} aria-hidden />
    </button>
  );
}

const BAR_BUTTON =
  "pressable grid size-8 flex-none place-items-center rounded-lg text-ink-2 hover:bg-fill-2 hover:text-ink aria-pressed:bg-fill-2 aria-pressed:text-ink [&_svg]:size-4";

/** What a small chat window of the desktop app adds to its title bar. */
function AsideButtons({ aside }: { aside: NonNullable<typeof asideWindow> }) {
  const { t } = useTranslation();
  const [onTop, setOnTop] = useState(aside.onTop);
  return (
    <>
      <button
        type="button"
        data-aside-on-top
        aria-pressed={onTop}
        aria-label={t("shell.aside.onTop")}
        title={t("shell.aside.onTop")}
        onClick={() => {
          setOnTop(!onTop);
          aside.setOnTop(!onTop);
        }}
        className={BAR_BUTTON}
      >
        <Pin aria-hidden fill={onTop ? "currentColor" : "none"} />
      </button>
      <button
        type="button"
        data-aside-to-main
        aria-label={t("shell.aside.toMain")}
        title={t("shell.aside.toMain")}
        onClick={() => aside.openInMain(window.location.pathname + window.location.search)}
        className={BAR_BUTTON}
      >
        <AppWindow aria-hidden />
      </button>
    </>
  );
}

/**
 * The blank top of a pane that draws no bar in the wide frame: where the island reaches the
 * window's top, it moves the window as the rest of the title bar does. Its parent is positioned
 * and keeps its top 36 px clear of controls; the row scrolls away with the page.
 */
export function TitleSpace() {
  return <div aria-hidden className="island-top:title-bar absolute inset-x-0 top-0 h-9" />;
}

/**
 * The desktop app's title bar over every page but the wide frame, whose top row is the title bar
 * itself: it moves the window, keeps clear of the window's buttons, names the app (at the start on
 * Windows, centred elsewhere, as each system does) and carries the menu button.
 */
export function TitleStrip() {
  const bar = useTitleBar();
  const name = useWindowName();
  if (!bar.overlay || bar.framed) return null;
  return (
    <div
      data-title-strip
      className="title-bar scheme-dark fixed inset-x-0 top-0 z-40 h-(--ng-titlebar-h) bg-frame"
    >
      <div className="absolute inset-y-0 left-[env(titlebar-area-x,0px)] flex w-[env(titlebar-area-width,100%)] items-center gap-1 px-1">
        {/* The window's title; the page's own title names it for assistive technology. */}
        <span
          aria-hidden
          className={cn(
            "min-w-0 flex-1 truncate text-footnote font-medium text-ink-2",
            bridge?.platform === "windows" ? "ps-2" : "text-center",
          )}
        >
          {name}
        </span>
        {asideWindow ? <AsideButtons aside={asideWindow} /> : <WindowMenuButton />}
      </div>
    </div>
  );
}
