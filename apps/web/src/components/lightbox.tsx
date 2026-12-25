import { useTranslation } from "@novogent/i18n";
import { IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowDownToLine, X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useBackdropPress } from "@/lib/backdrop-press";
import { useTitleBar } from "@/lib/title-bar";
import { useModalWhileMounted } from "@/lib/use-modal";

/** A download beside the lightbox's close button, for its `actions`. */
export function LightboxDownload({
  name,
  busy,
  onDownload,
}: {
  name: string;
  busy: boolean;
  onDownload: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      data-lightbox-download
      disabled={busy}
      aria-busy={busy || undefined}
      onClick={onDownload}
      aria-label={t("chat.replyFile.downloadNamed", { name })}
      title={t("chat.replyFile.download")}
      className={iconButtonVariants()}
    >
      {busy ? <Spinner /> : <ArrowDownToLine aria-hidden strokeWidth={1.85} />}
    </button>
  );
}

interface LightboxProps {
  open: boolean;
  onClose: () => void;
  /** What is shown, usually the file's name. */
  title: string;
  /** Controls before the close button. */
  actions?: ReactNode;
  children: ReactNode;
  /** The stage that holds the content. */
  className?: string;
}

/**
 * A picture or a page over the whole app window, inside the app: a native modal `<dialog>`, so the
 * app behind is inert and Escape closes it. The close button and a press on the empty ground close
 * it too, and focus returns to what opened it. It never leaves the app's window, which in the
 * desktop app and an installed web app has no browser controls to come back with. It exists only
 * while open, at the end of the body, so a chat's live log does not announce it.
 */
export function Lightbox(props: LightboxProps) {
  return props.open ? createPortal(<Shown {...props} />, document.body) : null;
}

function Shown({ onClose, title, actions, children, className }: LightboxProps) {
  const { t } = useTranslation();
  const ground = useBackdropPress<HTMLDivElement>(onClose);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { overlay } = useTitleBar();

  useModalWhileMounted(ref);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-lightbox
      onClose={onClose}
      // React carries a key out of a portal to what rendered it: Escape here closes this lightbox
      // only, never the side panel's reader or a drawer it was opened from.
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      className="m-0 flex h-dvh max-h-none w-full max-w-none animate-fade flex-col overflow-hidden border-0 bg-bg p-0 text-ink outline-none backdrop:bg-scrim"
    >
      {/* Under the window's buttons in the desktop app, the top row is the title bar while open. */}
      <div
        className={cn(
          "flex min-h-14 flex-none items-center gap-1 ps-[max(1rem,var(--ng-titlebar-start),env(safe-area-inset-left))] pe-[max(0.5rem,var(--ng-titlebar-end),env(safe-area-inset-right))] pt-[env(safe-area-inset-top)]",
          overlay && "title-bar",
        )}
      >
        <h2 id={titleId} dir="auto" className="min-w-0 flex-1 truncate text-subhead font-semibold">
          {title}
        </h2>
        {actions}
        <IconButton data-lightbox-close onClick={onClose} label={t("common.close")}>
          <X aria-hidden strokeWidth={2} />
        </IconButton>
      </div>
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a press on the empty ground closes, as in any lightbox; Escape and the close button are the keyboard's way out */}
      <div
        {...ground}
        className={cn(
          "relative grid min-h-0 flex-1 place-items-center overflow-auto px-[max(1rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))]",
          className,
        )}
      >
        {children}
      </div>
    </dialog>
  );
}
