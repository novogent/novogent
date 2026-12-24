import { useAskOnce } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { CircleAlert } from "lucide-react";
import { useCallback, useRef, type ReactNode, type Ref } from "react";

/**
 * An action that asks once, inline, before it changes something a tap cannot take back: turning a
 * channel off, restarting or starting messaging. The question takes focus on Cancel (the safe
 * choice), Escape puts it away, and focus goes back to the button that opened it.
 */
export function InlineConfirm({
  trigger,
  title,
  body,
  confirm,
  working,
  failed,
  tone = "danger",
  onConfirm,
}: {
  trigger: (open: () => void, ref: Ref<HTMLButtonElement>) => ReactNode;
  title: string;
  body: ReactNode;
  confirm: string;
  working: string;
  failed: string;
  tone?: "danger" | "bot";
  /** Resolves when done; rejects when nothing changed. */
  onConfirm: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const ask = useAskOnce(onConfirm, failed);
  const { busy } = ask;
  const returnFocus = useRef(false);
  // Callback refs move focus as the question appears and goes, without an effect per change.
  const focusCancel = useCallback((node: HTMLButtonElement | null) => node?.focus(), []);
  const focusTrigger = useCallback((node: HTMLButtonElement | null) => {
    if (node && returnFocus.current) {
      returnFocus.current = false;
      node.focus();
    }
  }, []);
  const back = () => {
    returnFocus.current = true;
  };
  const close = () => {
    back();
    ask.close();
  };

  if (!ask.asking) return <>{trigger(ask.open, focusTrigger)}</>;

  return (
    <section
      role="group"
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || busy) return;
        event.stopPropagation();
        close();
      }}
      className={`animate-fade rounded-2xl p-5 text-start ${tone === "danger" ? "bg-danger-soft" : "bg-fill-1"}`}
    >
      <h3 className="text-body font-semibold">{title}</h3>
      <div className="mt-1 text-subhead text-pretty text-ink-2">{body}</div>
      {ask.problem ? (
        <p role="alert" className="mt-2 flex gap-1.5 text-footnote text-ink">
          <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
          {ask.problem}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant={tone === "danger" ? "danger" : "primary"}
          data-confirm
          onClick={() => {
            back();
            ask.run();
          }}
          busy={busy}
        >
          {busy ? working : confirm}
        </Button>
        <button
          ref={focusCancel}
          type="button"
          onClick={close}
          disabled={busy}
          className={buttonVariants({ variant: "quiet" })}
        >
          {t("messaging.cancel")}
        </button>
      </div>
    </section>
  );
}
