import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";

import { usePaneId } from "./pane";

/** Find in chat: replaces the header while open. Enter steps back through the chat, Shift+Enter forward. */
export function FindBar({
  query,
  onQuery,
  current,
  total,
  onStep,
  onClose,
}: {
  query: string;
  onQuery: (query: string) => void;
  current: number;
  total: number;
  onStep: (direction: "previous" | "next") => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fieldId = usePaneId("chat-find");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.key === "Enter" ||
      ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "g")
    ) {
      event.preventDefault();
      onStep(event.shiftKey ? "next" : "previous");
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
      // Pressed again inside the field: the browser's own find takes over.
      onClose();
    }
  };
  return (
    <div role="search" data-scrolled className="relative z-10 shrink-0 scroll-edge">
      <div className="mx-auto flex h-14 max-w-(--ng-chat-w) items-center gap-1 px-2 sm:px-4">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-fill-1 px-3">
          <Search aria-hidden className="size-4 shrink-0 text-ink-2" />
          <span className="sr-only">{t("chat.find.label")}</span>
          <input
            ref={ref}
            id={fieldId}
            type="search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t("chat.find.label")}
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3"
          />
          {query ? (
            <span role="status" className="shrink-0 text-footnote text-ink-2 tabular-nums">
              {total === 0
                ? t("chat.find.none")
                : t("chat.find.count", { current: current + 1, total })}
            </span>
          ) : null}
        </label>
        <IconButton
          disabled={total === 0}
          onClick={() => onStep("previous")}
          label={t("chat.find.previous")}
        >
          <ChevronUp aria-hidden />
        </IconButton>
        <IconButton
          disabled={total === 0}
          onClick={() => onStep("next")}
          label={t("chat.find.next")}
        >
          <ChevronDown aria-hidden />
        </IconButton>
        <Button variant="accent" onClick={onClose} className="px-3">
          {t("chat.find.done")}
        </Button>
      </div>
    </div>
  );
}
