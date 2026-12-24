import { errorCodeOf } from "@novogent/core/queries";
import type { BotFaceState } from "@novogent/tokens";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";

import { BotFace } from "@/components/bot-face";

// The states every screen shares, drawn once: loading rows, a failure with its way forward, a
// notice in the page's flow, and an empty or settled place.

/** Loading rows in the shape of a list group, shown 120 ms into a load. */
export function ListSkeleton({ label, rows = 3 }: { label?: string; rows?: number }) {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={label ?? t("common.loading")} className="card overflow-hidden">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex min-h-13 items-center gap-3 px-4 py-2.5 not-first:separator-t compact:min-h-11 compact:py-2"
        >
          <Skeleton className="size-7 shrink-0 rounded-sm" />
          <span className="flex-1 space-y-2">
            <Skeleton className={cn("h-3", ["w-2/5", "w-1/3", "w-1/2"][index % 3])} />
            <Skeleton className={cn("h-2.5 opacity-60", ["w-3/5", "w-1/2", "w-2/3"][index % 3])} />
          </span>
        </div>
      ))}
    </SkeletonGroup>
  );
}

/**
 * What failed, in the person's words, and the one way forward. With `botId` the Bot's face says
 * it too: `offline` when the server or Hermes is out of reach, `error` otherwise.
 */
export function LoadError({
  message,
  onRetry,
  retry,
  botId,
  face = "offline",
}: {
  message: ReactNode;
  onRetry: () => void;
  /** The retry's words, when "Try again" is not what it does. */
  retry?: string;
  botId?: string;
  face?: Extract<BotFaceState, "offline" | "error">;
}) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="card flex flex-col items-center gap-3 px-5 py-10 text-center">
      {botId ? <BotFace botId={botId} size={48} state={face} /> : null}
      <p className="max-w-80 text-subhead text-pretty text-ink-2">{message}</p>
      <Button onClick={onRetry}>{retry ?? t("common.retry")}</Button>
    </div>
  );
}

/** Whether the server keeps what was asked for to the owners. */
export const isForbidden = (error: unknown) => errorCodeOf(error) === "FORBIDDEN";

/**
 * A query's loading rows, or its failure with a retry, until its data is in for `children`. What
 * the person has no right to read says so, with nothing to retry.
 */
export function Loaded<T>({
  query,
  failed,
  rows = 3,
  children,
}: {
  query: UseQueryResult<T>;
  /** What failed, in the person's words. */
  failed: string;
  rows?: number;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  if (query.isPending) return <ListSkeleton rows={rows} />;
  if (isForbidden(query.error)) return <EmptyState>{t("common.ownerOnly")}</EmptyState>;
  if (query.isError) return <LoadError message={failed} onRetry={() => void query.refetch()} />;
  return children(query.data);
}

const TONE = {
  info: "bg-fill-1 text-ink",
  warning: "bg-warning-soft text-ink",
  danger: "bg-danger-soft text-ink",
} as const;

/** A short notice in the page's flow, with an optional action at its end. `danger` is announced. */
export function Notice({
  tone = "info",
  icon,
  action,
  children,
  className,
  ...props
}: ComponentProps<"div"> & {
  tone?: keyof typeof TONE;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-3 rounded-xl px-4 py-3 text-subhead text-pretty",
        TONE[tone],
        className,
      )}
      {...props}
    >
      {icon ? (
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex shrink-0 [&_svg]:size-4.5",
            tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-ink-2",
          )}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}

/**
 * An empty or settled place: a picture (a Bot face, an icon chip), a title, a line of what to do,
 * and the action that does it. `quiet` drops the card for a place that is already on a surface.
 */
export function EmptyState({
  art,
  title,
  children,
  action,
  quiet = false,
  className,
  ...props
}: Omit<ComponentProps<"div">, "title"> & {
  art?: ReactNode;
  title?: ReactNode;
  action?: ReactNode;
  quiet?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 px-5 py-10 text-center",
        !quiet && "card",
        className,
      )}
      {...props}
    >
      {art}
      {title ? <p className="text-body font-semibold text-balance">{title}</p> : null}
      {children ? (
        <div className="max-w-80 text-subhead text-pretty text-ink-2">{children}</div>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

/** Hermes's own words, folded away: they are technical and English. */
export function HermesSays({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <details className="mt-1.5 rounded-lg bg-fill-1 px-3 text-footnote">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink-2 select-none hover:text-ink">
        {t("settings.hermesUpdate.hermesSays")}
      </summary>
      <pre className="pb-3 font-mono text-caption break-words whitespace-pre-wrap text-ink-2 select-text">
        {text}
      </pre>
    </details>
  );
}
