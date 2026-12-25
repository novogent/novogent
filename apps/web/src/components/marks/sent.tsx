import { sentMarkFile, type FileMark, type SentMark, type TimelineEntry } from "@novogent/core";
import { usePlaceText } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useCallback, useContext, useEffect, useRef } from "react";
import { toast } from "sonner";

import { SentMarkContext } from "./marking";

const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/** Shows the place of a sent comment through `show`, in the file as the conversation last named it. */
export function useShowSentMark(
  entries: readonly TimelineEntry[],
  show: (mark: FileMark, sent: SentMark) => void,
): (sent: SentMark) => void {
  const { t } = useTranslation();
  // Read at the press, so a growing reply does not draw every message again.
  const latest = useRef(entries);
  useEffect(() => {
    latest.current = entries;
  }, [entries]);
  return useCallback(
    (sent) => {
      const mark = sentMarkFile(latest.current, sent);
      if (mark) show(mark, sent);
      else toast.error(t("files.marks.notFound"));
    },
    [show, t],
  );
}

/** The comments on files a sent message carries, each opening its file at its place. */
export function SentMarks({ marks }: { marks: readonly SentMark[] }) {
  const { t } = useTranslation();
  const placeText = usePlaceText();
  const show = useContext(SentMarkContext);
  return (
    <ul aria-label={t("files.marks.sent")} className="flex flex-col gap-1.5">
      {marks.map((mark) => {
        const name = nameOf(mark.path);
        const place = placeText(mark.place);
        const said = (
          <>
            <span
              aria-hidden
              className="mt-px grid size-5 flex-none place-items-center rounded-full bg-fill-2 text-caption font-semibold tabular-nums"
            >
              {mark.number}
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex min-w-0 gap-1.5 text-footnote text-ink-2">
                <span dir="auto" className="min-w-0 truncate">
                  {name}
                </span>
                <span className="flex-none">{place}</span>
              </span>
              {mark.words ? (
                <span className="line-clamp-2 border-s-3 border-line-strong ps-2 text-footnote break-words text-ink-2">
                  {mark.words}
                </span>
              ) : null}
              {mark.note ? (
                <span className="break-words whitespace-pre-wrap">{mark.note}</span>
              ) : null}
            </span>
          </>
        );
        const look = "flex w-full min-w-0 gap-2 rounded-xl bg-fill-1 px-2.5 py-2 text-start";
        return (
          <li key={mark.number} data-sent-mark={mark.number}>
            {show ? (
              <button
                type="button"
                title={t("files.marks.open", { number: mark.number, name, place })}
                onClick={(event) => {
                  event.stopPropagation();
                  show(mark);
                }}
                className={`pressable min-h-11 ${look}`}
              >
                {said}
              </button>
            ) : (
              <div className={look}>{said}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
