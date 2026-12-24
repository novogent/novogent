import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useCallback, useId, useState } from "react";
import { toast } from "sonner";

/**
 * What a press cannot take back, said once more before it is done. The question takes focus on
 * Cancel and comes into view in a long sheet, and Escape puts away the question alone.
 */
export function Confirm({
  confirmId,
  title,
  body,
  action,
  busy,
  returnTo,
  onConfirm,
  onCancel,
  className,
}: {
  /** The id of the button that does it; several confirmations can stand on one page. */
  confirmId: string;
  title: string;
  body: string;
  /** The words of the button that does it. */
  action: string;
  busy: boolean;
  /** The selector of the button that asked, which takes focus back after a cancel. */
  returnTo: string;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const show = useCallback((node: HTMLElement | null) => {
    node?.querySelector("button")?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest" });
  }, []);
  const cancel = () => {
    onCancel();
    requestAnimationFrame(() => document.querySelector<HTMLElement>(returnTo)?.focus());
  };
  return (
    <section
      ref={show}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // The sheet around it would close on the same key.
        event.preventDefault();
        event.stopPropagation();
        if (!busy) cancel();
      }}
      className={cn("animate-fade scroll-my-4 rounded-xl bg-danger-soft p-4", className)}
    >
      <h3 id={`${id}-title`} className="text-subhead font-semibold">
        {title}
      </h3>
      <p id={`${id}-body`} className="mt-1 text-subhead text-ink-2">
        {body}
      </p>
      <div className="mt-4 flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
        <Button onClick={cancel} disabled={busy}>
          {t("groups.sheet.cancel")}
        </Button>
        <Button variant="danger" id={confirmId} onClick={onConfirm} busy={busy}>
          {action}
        </Button>
      </div>
    </section>
  );
}

/** The one confirmation before a group is deleted, which cannot be undone. */
export function DeleteGroupConfirm({
  onDelete,
  ...confirm
}: {
  confirmId: string;
  returnTo: string;
  onDelete: () => Promise<void>;
  onCancel: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      await onDelete();
    } catch {
      setDeleting(false);
      toast.error(t("groups.sheet.deleteFailed"));
    }
  };

  return (
    <Confirm
      {...confirm}
      title={t("groups.sheet.deleteTitle")}
      body={t("groups.sheet.deleteBody")}
      action={t("groups.sheet.deleteConfirm")}
      busy={deleting}
      onConfirm={() => void remove()}
    />
  );
}
