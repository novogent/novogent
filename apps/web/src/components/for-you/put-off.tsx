import { returnsAt } from "@novogent/api/schemas/put-off";
import type { Standing } from "@novogent/core";
import { standingOf, useLater, useRoutineWords, type Waits } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { LaterMenu } from "./later-menu";

/**
 * What the person put off, folded to how many and when the next is back; opened, each with when it
 * is back and Bring back now. Nothing while nothing is put off.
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
  const next = items[0];
  if (!next) return null;
  return (
    <section data-put-off={items.length}>
      <Button
        variant="accent"
        size="sm"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((was) => !was)}
      >
        {t("shell.forYou.later.count", { count: items.length, when: moment(next.until) })}
        <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      <ul id={listId} hidden={!open} className="card mt-1 py-1">
        {items.map(({ key, until, item }) => {
          const { title, back } = children(item);
          return (
            <li
              key={key}
              data-put-off-item={key}
              className="flex min-h-14 items-center gap-3 py-2 ps-3.5 pe-2.5 not-first:separator-t"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-subhead font-medium">{title}</span>
                <span className="truncate text-footnote text-ink-2">
                  {t("shell.forYou.later.until", { when: moment(until) })}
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

/** Brings back now what the person put off. */
export function BringBack({ standing }: { standing: Pick<Standing, "key" | "mark"> }) {
  const { t } = useTranslation();
  const later = useLater(standing);
  return (
    <Button size="sm" data-action="bring-back" busy={later.busy} onClick={later.bringBack}>
      {t("shell.forYou.later.back")}
    </Button>
  );
}

/**
 * Under an open item: Later, or for one put off, when it is back and the way to bring it back. An
 * item already answered has neither.
 */
export function ItemLater({ item, until }: { item: Waits; until: number | null }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const standing = standingOf(item);
  const later = useLater(standing);
  if (!item.open) return null;
  return (
    <div
      data-later-for={item.key}
      className="mt-3 flex flex-wrap items-center justify-end gap-3 px-1"
    >
      {until === null ? (
        <LaterMenu
          disabled={later.busy}
          closes={standing.deadline}
          onPick={(at) =>
            later.putOff(at, returnsAt({ until: at, since: Date.now() }, standing.deadline))
          }
        />
      ) : (
        <>
          <p className="min-w-0 flex-1 text-footnote text-ink-2">
            {t("shell.forYou.later.until", { when: moment(until) })}
          </p>
          <BringBack standing={standing} />
        </>
      )}
    </div>
  );
}
