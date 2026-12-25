import type { RoomRow } from "@novogent/core";
import { useJoinNames, type MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { QuietNote } from "@/components/chat/notes";

import { FaceRow } from "./faces";

type Fold = Extract<RoomRow, { kind: "fold" }>;

function useNames(members: readonly MemberView[]) {
  const { t } = useTranslation();
  const join = useJoinNames();
  return (ids: readonly string[]) =>
    join(
      ids.map(
        (id) => members.find((member) => member.id === id)?.name ?? t("groups.notes.someone"),
      ),
    );
}

/** What Bots said to each other in a finished round, in one row that opens in its place. */
export function FoldRow({
  fold,
  members,
  children,
}: {
  fold: Fold;
  members: readonly MemberView[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const names = useNames(members);
  const [open, setOpen] = useState(false);
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  // The browser's own find reaches the closed messages and opens the row that holds a match.
  // React knows neither the value nor the event.
  useEffect(() => {
    const element = body.current;
    if (!element) return;
    if (open) {
      element.removeAttribute("hidden");
      return;
    }
    element.setAttribute("hidden", "until-found");
    const show = () => setOpen(true);
    element.addEventListener("beforematch", show);
    return () => element.removeEventListener("beforematch", show);
  }, [open]);
  return (
    <div data-fold={fold.count} className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="pressable flex min-h-11 w-full items-center gap-2.5 rounded-xl bg-fill-1 px-3 py-2 text-start text-footnote text-ink-2 hover:bg-fill-2"
      >
        <FaceRow
          size={22}
          faces={fold.botIds.map((botId) => ({
            id: botId,
            hue: members.find((member) => member.id === botId)?.hue ?? 0,
          }))}
        />
        <span className="min-w-0 flex-1">
          {t("groups.notes.folded", { names: names(fold.botIds), count: fold.count })}
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>
      <div id={id} ref={body}>
        <div className="flex flex-col gap-6 pt-6">{children}</div>
      </div>
    </div>
  );
}

/** The Bots that read a round and said nothing in it. */
export function QuietLine({
  botIds,
  members,
}: {
  botIds: readonly string[];
  members: readonly MemberView[];
}) {
  const { t } = useTranslation();
  const names = useNames(members);
  return (
    <div data-note="quiet" data-bots={botIds.join(" ")}>
      <QuietNote>
        {t("groups.notes.quiet", { names: names(botIds), count: botIds.length })}
      </QuietNote>
    </div>
  );
}
