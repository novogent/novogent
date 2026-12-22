import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useId, useState } from "react";
import { toast } from "sonner";

/** The one confirmation before a group is deleted, which cannot be undone. */
export function DeleteGroupConfirm({
  confirmId,
  onDelete,
  onCancel,
  className,
}: {
  /** The id of the button that deletes; several confirmations can stand on one page. */
  confirmId: string;
  onDelete: () => Promise<void>;
  onCancel: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const id = useId();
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
    <section
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      className={cn("rounded-xl bg-danger-soft p-4", className)}
    >
      <h3 id={`${id}-title`} className="text-subhead font-semibold">
        {t("groups.sheet.deleteTitle")}
      </h3>
      <p id={`${id}-body`} className="mt-1 text-subhead text-ink-2">
        {t("groups.sheet.deleteBody")}
      </p>
      <div className="mt-4 flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:justify-end">
        <Button onClick={onCancel} disabled={deleting}>
          {t("groups.sheet.cancel")}
        </Button>
        <Button variant="danger" id={confirmId} onClick={() => void remove()} busy={deleting}>
          {t("groups.sheet.deleteConfirm")}
        </Button>
      </div>
    </section>
  );
}
