import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Check, Circle, CircleAlert } from "lucide-react";

export type StepState = "done" | "now" | "next" | "failed";

/**
 * What a long piece of work takes, as rows that fill in while the server reports each step: an
 * empty circle until it runs, a spinner while it does, then a check, or a warning when it failed.
 */
export function StepList({
  steps,
  className,
}: {
  steps: readonly { id: string; label: string; state: StepState }[];
  className?: string;
}) {
  return (
    <ol className={cn("text-start", className)}>
      {steps.map(({ id, label, state }) => (
        <li
          key={id}
          data-step={id}
          data-state={state}
          aria-current={state === "now" ? "step" : undefined}
          className="flex min-h-11 items-center gap-3 py-2.5 not-first:separator-t"
        >
          <span aria-hidden className="grid size-5 shrink-0 place-items-center">
            {state === "done" ? (
              <Check className="size-4.5 text-success" strokeWidth={2.5} />
            ) : state === "failed" ? (
              <CircleAlert className="size-4.5 text-danger" strokeWidth={2.25} />
            ) : state === "now" ? (
              <Spinner className="text-ink" />
            ) : (
              <Circle className="size-3.5 text-ink-3" strokeWidth={2.25} />
            )}
          </span>
          <span
            className={cn(
              "min-w-0 text-subhead",
              state === "now" ? "text-shimmer font-medium" : null,
              state === "next" ? "text-ink-2" : null,
            )}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
