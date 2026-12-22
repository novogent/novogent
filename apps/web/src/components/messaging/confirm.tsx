import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { CircleAlert } from "lucide-react";
import { useCallback, useRef, useState, type ReactNode, type Ref } from "react";

import { channelIssue } from "./parts";

type Step = "closed" | "asking" | "working" | { issue: ReturnType<typeof channelIssue> };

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
  const [step, setStep] = useState<Step>("closed");
  const returnFocus = useRef(false);
  // Callback refs move focus as the question appears and goes, without an effect per change.
  const focusCancel = useCallback((node: HTMLButtonElement | null) => node?.focus(), []);
  const focusTrigger = useCallback((node: HTMLButtonElement | null) => {
    if (node && returnFocus.current) {
      returnFocus.current = false;
      node.focus();
    }
  }, []);
  const close = () => {
    returnFocus.current = true;
    setStep("closed");
  };

  if (step === "closed") return <>{trigger(() => setStep("asking"), focusTrigger)}</>;

  const busy = step === "working";
  const run = () => {
    setStep("working");
    onConfirm().then(close, (error: unknown) => setStep({ issue: channelIssue(error) }));
  };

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
      {typeof step === "object" ? (
        <p role="alert" className="mt-2 flex gap-1.5 text-footnote text-ink">
          <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
          {step.issue ? t(step.issue) : failed}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant={tone === "danger" ? "danger" : "primary"}
          data-confirm
          onClick={run}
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
