import { keyHint, SHORTCUT_KEYS } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import type { LucideIcon } from "lucide-react";

import { applePlatform } from "@/components/palette/state";

/** "mod+shift+b" as `aria-keyshortcuts` writes it: Meta+Shift+B on Apple devices, Control elsewhere. */
function ariaKeys(combo: string): string {
  return combo
    .split("+")
    .map((key) =>
      key === "mod"
        ? applePlatform
          ? "Meta"
          : "Control"
        : key === "shift"
          ? "Shift"
          : key.toUpperCase(),
    )
    .join("+");
}

/**
 * The button that folds a column of the wide frame (the page rail, the list of Bots) to its icons
 * or faces, or takes both out of sight, and opens it again. Its name says what a press does and its
 * tooltip adds its keys.
 */
export function FoldButton({
  folded,
  onFold,
  controls,
  shortcut,
  labels,
  icons,
  className,
}: {
  folded: boolean;
  onFold: (folded: boolean) => void;
  /** The id of the column it folds. */
  controls: string;
  shortcut: "foldList" | "foldRail" | "hideColumns";
  labels: { fold: string; unfold: string };
  icons: { fold: LucideIcon; unfold: LucideIcon };
  className: string;
}) {
  const { t } = useTranslation();
  const combo = SHORTCUT_KEYS[shortcut];
  const label = folded ? labels.unfold : labels.fold;
  const Icon = folded ? icons.unfold : icons.fold;
  return (
    <button
      type="button"
      data-fold={shortcut === "hideColumns" ? "columns" : controls}
      // Hidden columns are not in the page, so there is nothing to name.
      aria-controls={shortcut === "hideColumns" && folded ? undefined : controls}
      aria-label={label}
      aria-keyshortcuts={ariaKeys(combo)}
      title={t("shell.withKeys", { label, keys: keyHint(combo, applePlatform) })}
      onClick={() => onFold(!folded)}
      className={className}
    >
      <Icon className="size-4.5" strokeWidth={1.8} aria-hidden />
    </button>
  );
}
