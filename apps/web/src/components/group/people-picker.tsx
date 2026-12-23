import { personId } from "@novogent/api/schemas/person";
import type { Participant } from "@novogent/api/schemas/participant";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Check } from "lucide-react";

import { usePeoplePictures } from "@/components/chat/speaker";
import { PersonMark } from "@/components/person-mark";
import { ListSkeleton, LoadError } from "@/components/states";

/** The people who may be brought into a conversation with the picked Bots, each a check row. */
export function PeoplePicker({
  people,
  failed,
  onRetry,
  picked,
  onToggle,
  disabled,
  none,
  hint,
}: {
  /** Undefined while they are read. */
  people: readonly Participant[] | undefined;
  failed: boolean;
  onRetry: () => void;
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  disabled: boolean;
  /** What stands in place of an empty list, and below the list, when a new conversation's words do not fit. */
  none?: string;
  hint?: string;
}) {
  const { t } = useTranslation();
  const pictures = usePeoplePictures((people?.length ?? 0) > 0);
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="px-4 pb-2 text-footnote font-semibold text-ink-2">
        {t("groups.people.title")}
      </legend>
      {failed ? (
        <LoadError message={t("groups.people.loadFailed")} onRetry={onRetry} />
      ) : !people ? (
        <ListSkeleton rows={2} />
      ) : people.length === 0 ? (
        <p className="card px-4 py-3.5 text-subhead text-ink-2">
          {none ?? t("groups.people.none")}
        </p>
      ) : (
        <ul className="card overflow-hidden">
          {people.map(({ id, name }, index) => {
            const on = picked.has(id);
            return (
              <li key={id}>
                <label className="relative flex min-h-13 cursor-pointer items-center gap-3 px-4 py-2 select-none hover:bg-fill-1 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring">
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={on}
                    onChange={() => onToggle(id)}
                    data-person={id}
                  />
                  <PersonMark
                    name={name}
                    picture={pictures.get(personId(id)) ?? null}
                    className="size-7 bg-fill-3 text-caption text-ink"
                  />
                  <span
                    className={cn(
                      "flex min-w-0 flex-1 items-center self-stretch",
                      index < people.length - 1 && "hairline-b",
                    )}
                  >
                    <span className="truncate text-body font-medium">{name}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-6 flex-none place-items-center rounded-full transition-colors",
                      on ? "bg-accent text-accent-ink" : "ring-[1.5px] ring-line-strong ring-inset",
                    )}
                  >
                    {on ? <Check className="size-4" strokeWidth={2.75} /> : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <p className="px-4 pt-2 text-footnote text-pretty text-ink-2">
        {hint ?? t("groups.people.pickHint")}
      </p>
    </fieldset>
  );
}
