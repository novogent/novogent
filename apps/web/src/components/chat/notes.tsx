import type { TurnFailure } from "@novogent/api/schemas/turn-failure";
import { hasFormatting, type Aside, type BudgetStopper } from "@novogent/core";
import { useAccessStatus, useFailedWords, useStopWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Spinner } from "@novogent/ui/components/spinner";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  Layers,
  MessageCircleQuestion,
  Square,
  SquareTerminal,
  WifiOff,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Notice } from "@/components/states";

import { Markdown } from "./markdown";
import { useChatPlace, usePaneId } from "./pane";

/**
 * The Bot is stopped by a budget or by the share of its subscription kept back, until a person
 * raises the budget or lets it work again, both on the Budget screen, which opens for whoever may.
 */
export function BudgetNote({
  by,
  name,
  children,
}: {
  by: BudgetStopper;
  name: string;
  /** What the stop means for a message. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const words = useStopWords();
  const { may } = useAccessStatus();
  const noteId = usePaneId("budget-note");
  return (
    <Notice
      id={noteId}
      tone="danger"
      icon={<AlertCircle />}
      action={
        may("budget") ? (
          <Link to="/company/budget" className={buttonVariants({ size: "sm" })}>
            {t("chat.budgetOpen")}
          </Link>
        ) : null
      }
    >
      <p>{words(by, name)}</p>
      {children}
    </Notice>
  );
}

/** A failure that belongs in the thread: what happened and, when it can help, Try again. */
export function ErrorNote({
  text,
  detail,
  onRetry,
}: {
  text: string;
  detail?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Notice
      tone="danger"
      icon={<AlertCircle />}
      action={
        onRetry ? (
          <Button size="sm" onClick={onRetry}>
            {t("chat.tryAgain")}
          </Button>
        ) : undefined
      }
    >
      <p>{text}</p>
      {detail ? <p className="mt-0.5 text-footnote break-words text-ink-2">{detail}</p> : null}
    </Notice>
  );
}

/** A quiet centred line in the thread, such as "Stopped". */
export function QuietNote({ children }: { children: ReactNode }) {
  return <p className="mx-auto max-w-96 text-center text-footnote text-ink-2">{children}</p>;
}

/** An earlier reply that failed, where it stopped. */
export function FailedLine({ name, failure }: { name: string; failure: TurnFailure | undefined }) {
  return <QuietNote>{useFailedWords(name, failure)}</QuietNote>;
}

/** Where the person stopped a reply that had said nothing yet. */
export function StoppedLine() {
  const { t } = useTranslation();
  return <QuietNote>{t("chat.stopped")}</QuietNote>;
}

const ASIDE_ICONS = {
  btw: MessageCircleQuestion,
  command: SquareTerminal,
  background: Layers,
} as const;

/**
 * The answer to a side question, what a command printed, or a request the Bot does in the
 * background: running, its result, or why it did not finish, with its session to open once done.
 */
export function AsideCard({
  aside,
  botId,
  onDismiss,
}: {
  aside: Aside;
  botId: string;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const place = useChatPlace();
  const Icon = ASIDE_ICONS[aside.kind];
  const done = aside.kind === "background" && aside.text !== undefined;
  const quoted = aside.question !== undefined && hasFormatting(aside.question);
  return (
    <section
      aria-label={t(`chat.aside.${aside.kind}`)}
      data-aside={aside.kind}
      className="rounded-xl bg-fill-1 p-4"
    >
      <div className="mb-2 flex items-start gap-2">
        <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="min-w-0 flex-1 text-footnote text-ink-2">
          <span className="font-medium text-ink">{t(`chat.aside.${aside.kind}`)}</span>
          {aside.question && !quoted ? ` · ${aside.question}` : ""}
        </p>
        <IconButton
          onClick={onDismiss}
          label={t("chat.aside.dismiss")}
          size="sm"
          className="-m-1.5"
        >
          <X aria-hidden />
        </IconButton>
      </div>
      {quoted ? (
        <div className="mb-3 text-ink-2">
          <Markdown text={aside.question ?? ""} />
        </div>
      ) : null}
      {aside.text === undefined ? (
        <p className="text-subhead text-shimmer" role="status">
          {t(aside.kind === "background" ? "chat.aside.working" : "chat.aside.waiting")}
        </p>
      ) : aside.failed ? (
        <div className="flex items-start gap-2 text-subhead" role="alert">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
          <p className="min-w-0 break-words">
            <span className="font-medium text-danger">{t("chat.aside.failed")}</span>
            {aside.text ? ` · ${aside.text}` : ""}
          </p>
        </div>
      ) : aside.kind === "command" ? (
        <pre className="overflow-x-auto font-mono text-footnote leading-[1.6] whitespace-pre-wrap">
          {aside.text}
        </pre>
      ) : (
        <Markdown text={aside.text} />
      )}
      {done ? (
        <Link
          {...place({ botId, topic: aside.id })}
          className={cn(buttonVariants({ variant: "quiet", size: "sm" }), "mt-2 -ms-2")}
        >
          {t("chat.aside.open")}
        </Link>
      ) : null}
    </section>
  );
}

/** "Still running a command", with Stop for each, while a turn left commands running. */
export function RunningCommands({
  processes,
  onStop,
}: {
  processes: { id: string; command: string | null }[];
  onStop: (id: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [stopping, setStopping] = useState<string | null>(null);
  if (processes.length === 0) return null;
  return (
    <div role="status" className="flex flex-col gap-1 rounded-xl bg-fill-1 px-3 py-2">
      <p className="flex items-center gap-2 px-1 text-footnote text-ink-2">
        <Spinner className="size-3.5 text-accent" />
        {t("chat.processes.running", { count: processes.length })}
      </p>
      {processes.map((process) => (
        <div key={process.id} className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate px-1 font-mono text-caption text-ink-2">
            {process.command ?? process.id}
          </code>
          <Button
            variant="quiet"
            size="sm"
            disabled={stopping === process.id}
            onClick={() => {
              setStopping(process.id);
              onStop(process.id)
                .catch(() => toast.error(t("chat.processes.stopFailed")))
                .finally(() => setStopping(null));
            }}
            aria-label={t("chat.processes.stopLabel", { command: process.command ?? process.id })}
            icon={<Square aria-hidden className="fill-current" />}
            className="gap-1.5 [&_svg]:size-3"
          >
            {t("chat.processes.stop")}
          </Button>
        </div>
      ))}
    </div>
  );
}

/** Above the composer while the chat cannot hear from the server. */
export function ConnectionLine({ online }: { online: boolean }) {
  const { t } = useTranslation();
  return (
    <p role="status" className="flex items-center justify-center gap-2 text-footnote text-ink-2">
      {online ? <Spinner className="size-3.5" /> : <WifiOff aria-hidden className="size-3.5" />}
      {online ? t("chat.connectionLost") : t("chat.offline")}
    </p>
  );
}
