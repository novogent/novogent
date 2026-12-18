import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * "Forget everything": Hermes keeps no copy of the memory it resets, so this is the one change on
 * the page that asks first, inline, naming what is lost.
 */
export function ForgetEverything({
  name,
  count,
  onConfirm,
}: {
  name: string;
  count: number;
  /** Resolves when everything was forgotten; rejects when nothing was. */
  onConfirm: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Opening moves focus to Cancel, the safe choice; closing returns it to the button.
  useEffect(() => {
    if (open) cancelRef.current?.focus();
    else if (wasOpen.current) openRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  if (!open) {
    return (
      <button
        ref={openRef}
        type="button"
        data-forget-all
        onClick={() => setOpen(true)}
        className={buttonVariants({ variant: "quietDanger" })}
      >
        {t("memory.forgetAll.open")}
      </button>
    );
  }

  const confirm = async () => {
    setState("working");
    try {
      await onConfirm();
    } catch {
      setState("failed");
    }
  };

  return (
    <section
      aria-labelledby="forget-all-title"
      className="animate-fade rounded-2xl bg-danger-soft p-5"
      onKeyDown={(event) => {
        if (event.key === "Escape" && state !== "working") {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <h2 id="forget-all-title" className="text-body font-semibold">
        {t("memory.forgetAll.title", { name })}
      </h2>
      <p className="mt-1 text-subhead text-pretty text-ink-2">
        {t("memory.forgetAll.body", { count, name })}
      </p>
      {state === "failed" ? (
        <p role="alert" className="mt-2 flex gap-1.5 text-footnote text-ink">
          <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
          {t("memory.forgetAll.failed")}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="danger"
          onClick={() => void confirm()}
          data-forget-all-confirm
          busy={state === "working"}
        >
          {state === "working" ? t("memory.forgetAll.working") : t("memory.forgetAll.confirm")}
        </Button>
        <button
          ref={cancelRef}
          type="button"
          onClick={() => {
            setOpen(false);
            setState("idle");
          }}
          disabled={state === "working"}
          className={buttonVariants({ variant: "quiet" })}
        >
          {t("memory.cancel")}
        </button>
      </div>
    </section>
  );
}
