import { appShortcut, keyCaps } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { useShell } from "@/components/shell/shell-context";

import {
  applePlatform,
  closeLayer,
  finePointer,
  openLayer,
  openPalette,
  openShortcuts,
} from "./state";

/** A key combination as caps (⌘ K, or Ctrl K), read out in words. */
export function Keys({ combo, small }: { combo: string; small?: boolean }) {
  const { t } = useTranslation();
  const caps = keyCaps(combo, applePlatform);
  const spoken = caps.map((cap) =>
    cap.name ? t(`palette.shortcuts.keys.${cap.name}`) : cap.label,
  );
  return (
    <kbd className={cn("flex items-center font-sans", small ? "gap-0.5" : "gap-1")}>
      <span className="sr-only">{spoken.join(" ")}</span>
      {caps.map((cap, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            "inline-flex items-center justify-center rounded-sm bg-fill-2 font-medium text-ink-2 tabular-nums hairline-b",
            small ? "h-5 min-w-5 px-1 text-caption" : "h-6 min-w-6 px-1.5 text-footnote",
          )}
        >
          {cap.label}
        </span>
      ))}
    </kbd>
  );
}

/** A dialog, alert or menu other than the palette's own layers holds the keys. */
function otherLayerOpen(): boolean {
  return [...document.querySelectorAll("dialog[open], [role='alertdialog'], [role='menu']")].some(
    (element) =>
      !element.closest("[data-palette-layer]") && !element.querySelector("[data-palette-layer]"),
  );
}

/**
 * The app-wide shortcuts, mounted once in the frame: ⌘/Ctrl+K search and commands, ⌘/Ctrl+N a new
 * Bot, ⌘/Ctrl+/ the shortcut help. They hold a modifier, so they work while typing; while another
 * sheet or menu is open they leave its keys alone. Alt+Up and Alt+Down belong to the roster.
 */
export function usePaletteShortcuts(): void {
  const navigate = useNavigate();
  const { canMake } = useShell().roster;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const shortcut = appShortcut(
        {
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          altGraph: event.getModifierState("AltGraph"),
        },
        applePlatform,
      );
      // The columns' own keys belong to the wide frame, which listens for them itself.
      if (
        !shortcut ||
        shortcut === "foldList" ||
        shortcut === "foldRail" ||
        shortcut === "hideColumns" ||
        otherLayerOpen()
      )
        return;
      event.preventDefault();
      if (event.repeat) return;
      const open = openLayer();
      if (shortcut === "palette") {
        if (open === "palette") closeLayer();
        else openPalette();
      } else if (shortcut === "shortcuts") {
        if (open === "shortcuts") closeLayer();
        else if (finePointer()) openShortcuts();
      } else if (canMake) {
        closeLayer();
        void navigate({ to: "/bots/new" });
      }
    };
    // Capture: the app's own shortcut runs before a field or a screen reacts to the same keys.
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [navigate, canMake]);
}
