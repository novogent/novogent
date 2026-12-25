import { usePlaceText } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useMemo, type RefObject } from "react";

import { CommentButton, MarkPin, type FileMarks } from "./marking";

/** Under a recording or a video: a comment on the second it stands at, and the seconds commented on. */
export function TimeMarks({
  media,
  marks,
}: {
  media: RefObject<HTMLMediaElement | null>;
  marks: FileMarks;
}) {
  const { t } = useTranslation();
  const placeText = usePlaceText();
  const { shown, open } = marks;
  useEffect(() => {
    const place = shown?.mark.place;
    if (place?.kind === "time" && media.current) media.current.currentTime = place.at;
  }, [shown, media]);
  // A comment opens at its second.
  const seeking = useMemo<FileMarks>(
    () => ({
      ...marks,
      open: (id) => {
        const place = marks.marks.find((mark) => mark.id === id)?.place;
        if (place?.kind === "time" && media.current) media.current.currentTime = place.at;
        open(id);
      },
    }),
    [marks, open, media],
  );
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 pt-2">
      {marks.marks.length ? (
        <ul aria-label={t("files.marks.sent")} className="flex min-w-0 flex-1 flex-wrap gap-5">
          {marks.marks.map((mark) => (
            <li key={mark.id} className="flex items-center gap-2 text-footnote tabular-nums">
              <MarkPin mark={mark} marks={seeking} className="relative" />
              {placeText(mark.place)}
            </li>
          ))}
        </ul>
      ) : null}
      <CommentButton
        marks={marks}
        hint={t("files.marks.timeHint")}
        onPress={() => {
          const player = media.current;
          player?.pause();
          marks.add("", { kind: "time", at: player?.currentTime ?? 0 });
        }}
      />
    </div>
  );
}
