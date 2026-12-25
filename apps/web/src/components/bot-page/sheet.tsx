import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { PopupLayer } from "@novogent/ui/hooks/use-popup-layer";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { useBackdropPress } from "@/lib/backdrop-press";

const WIDTH = {
  narrow: "min-[900px]:max-w-110",
  wide: "min-[900px]:max-w-140",
  split: "min-[900px]:max-w-200",
};

/**
 * A sheet: a bottom sheet on phones, a centred dialog from 900 px. It is a native modal `<dialog>`,
 * so the page behind is inert, Esc closes it and focus returns to what opened it. Its content
 * mounts on every open, so each opening starts fresh. `surface="frame"` continues the navigation
 * frame: its black in both themes, with 8 px around content that brings its own card. `split` has
 * room for two columns from 900 px.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  action,
  footer,
  children,
  width = "narrow",
  surface = "elevated",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** The sheet's one main action, before its close button. */
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  width?: "narrow" | "wide" | "split";
  surface?: "elevated" | "frame";
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const backdrop = useBackdropPress<HTMLDialogElement>(() => onOpenChange(false));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // The sheet itself takes focus, not its first control.
      dialog.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // React hands on the close of a sheet that opened from this one.
      onClose={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
      {...backdrop}
      className={`m-0 mt-auto max-h-[calc(100dvh-var(--ng-inset-top)-12px)] w-full max-w-none overflow-hidden border-0 rounded-t-3xl p-0 text-ink shadow-sheet outline-none backdrop:bg-scrim open:animate-rise min-[900px]:m-auto min-[900px]:max-h-[min(720px,calc(100dvh-48px))] min-[900px]:rounded-3xl min-[900px]:shadow-float min-[900px]:ring-1 min-[900px]:ring-line ${WIDTH[width]} ${surface === "frame" ? "scheme-dark bg-frame" : "bg-elevated"}`}
    >
      {open ? (
        <div className="flex max-h-[inherit] flex-col">
          <div aria-hidden className="flex h-5.5 shrink-0 items-center justify-center">
            <span className="h-1.25 w-9 rounded-full bg-fill-3 min-[900px]:hidden" />
          </div>
          <div
            className={`flex shrink-0 gap-2 ps-5 pe-4 pb-2.5 min-[900px]:gap-3 min-[900px]:px-7 min-[900px]:pb-3 ${description ? "items-start" : "items-center"}`}
          >
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-heading text-headline text-balance">
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="mt-0.5 text-subhead text-pretty text-ink-2">
                  {description}
                </p>
              ) : null}
            </div>
            {action}
            <IconButton
              variant="soft"
              label={t("botEditor.close")}
              onClick={() => onOpenChange(false)}
              className="compact:size-11 [&_svg]:size-4.5"
            >
              <X strokeWidth={2.2} aria-hidden />
            </IconButton>
          </div>
          {/* Its top 4 px lie under the title's space, so the first field's focus ring is not cut off. */}
          <div
            className={`-mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain pt-1 ${surface === "frame" ? "px-2 pb-[max(env(safe-area-inset-bottom),8px)]" : "px-4 pb-6 min-[900px]:px-7"}`}
          >
            <PopupLayer.Provider value={ref}>{children}</PopupLayer.Provider>
          </div>
          {footer ? (
            <div className="shrink-0 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)] hairline-t min-[900px]:px-7">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
