import { REMOVED_UNTIL, returnsAt } from "@novogent/api/schemas/put-off";
import type { Standing } from "@novogent/core";
import { standingOf, usePutOff, useRoutineWords, type Waits } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { LaterMenu } from "./later-menu";

/**
 * What the person put off or removed, folded to how many and when the next is back; opened, each with
 * when it is back and Bring back now. Nothing while nothing is away.
 */
export function PutOffList<T>({
  items,
  children,
}: {
  items: readonly { key: string; until: number; item: T }[];
  /** One item's title and its way back. */
  children: (item: T) => { title: ReactNode; back: ReactNode };
}) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const timed = items.filter(({ until }) => until !== REMOVED_UNTIL);
  const removed = items.length - timed.length;
  const next = timed[0];
  if (items.length === 0) return null;
  return (
    <section data-put-off={items.length}>
      <Button
        variant="accent"
        size="sm"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((was) => !was)}
      >
        {[
          next
            ? t("shell.forYou.later.count", { count: timed.length, when: moment(next.until) })
            : null,
          removed > 0 ? t("shell.forYou.later.removedCount", { count: removed }) : null,
        ]
          .filter((part) => part !== null)
          .join(" · ")}
        <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      <ul id={listId} hidden={!open} className="card mt-1 py-1">
        {items.map(({ key, until, item }) => {
          const { title, back } = children(item);
          return (
            <li
              key={key}
              data-put-off-item={key}
              data-removed={until === REMOVED_UNTIL || undefined}
              className="flex min-h-14 items-center gap-3 py-2 ps-3.5 pe-2.5 not-first:separator-t"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-subhead font-medium">{title}</span>
                <span className="truncate text-footnote text-ink-2">
                  <AwayLine until={until} />
                </span>
              </span>
              {back}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** When what is away is back, or that the person removed it. */
function AwayLine({ until }: { until: number }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  return until === REMOVED_UNTIL
    ? t("shell.forYou.later.removedLine")
    : t("shell.forYou.later.until", { when: moment(until) });
}

/** Takes something that waits off this person's list, with Undo. */
export function RemoveItem({
  standing,
  size,
}: {
  standing: Pick<Standing, "key" | "mark">;
  size?: "sm";
}) {
  const { t } = useTranslation();
  const later = usePutOff(standing);
  return (
    <Button
      variant="quiet"
      size={size}
      data-action="remove-item"
      busy={later.busy}
      onClick={later.removeItem}
    >
      {t("shell.forYou.later.remove")}
    </Button>
  );
}

/** Brings back now what the person put off or removed. */
export function BringBack({ standing }: { standing: Pick<Standing, "key" | "mark"> }) {
  const { t } = useTranslation();
  const later = usePutOff(standing);
  return (
    <Button size="sm" data-action="bring-back" busy={later.busy} onClick={later.bringBack}>
      {t("shell.forYou.later.back")}
    </Button>
  );
}

/**
 * Under an open item: Remove and Later, or for one that is away, when it is back and the way to bring
 * it back. An item already answered has neither.
 */
export function ItemLater({ item, until }: { item: Waits; until: number | null }) {
  const standing = standingOf(item);
  const later = usePutOff(standing);
  if (!item.open) return null;
  return (
    <div
      data-later-for={item.key}
      className="mt-3 flex flex-wrap items-center justify-end gap-3 px-1"
    >
      {until === null ? (
        <>
          <RemoveItem standing={standing} />
          <LaterMenu
            disabled={later.busy}
            closes={standing.deadline}
            onPick={(at) =>
              later.putOff(at, returnsAt({ until: at, since: Date.now() }, standing.deadline))
            }
          />
        </>
      ) : (
        <>
          <p className="min-w-0 flex-1 text-footnote text-ink-2">
            <AwayLine until={until} />
          </p>
          <BringBack standing={standing} />
        </>
      )}
    </div>
  );
}
