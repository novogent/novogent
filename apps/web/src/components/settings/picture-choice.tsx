import { MARK_PICTURE, type PictureSize } from "@novogent/api/schemas/picture";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useId, useRef, useState, type ReactNode } from "react";

import { pictureFrom } from "@/lib/picture";

/**
 * A round picture with a button to choose another from the device and one to take it away. The
 * file becomes the small picture the server takes (`pictureFrom`, at `size`) before `onPick` gets it.
 */
export function PictureChoice({
  label,
  mark,
  chosen,
  fit,
  size = MARK_PICTURE,
  saving,
  failed,
  note,
  action,
  onPick,
}: {
  label: string;
  /** The picture as it shows, or what shows without one, 64 px round. */
  mark: ReactNode;
  chosen: boolean;
  fit: "cover" | "contain";
  /** How large a picture to make: a person's or a company's unless given. */
  size?: PictureSize;
  saving: boolean;
  /** Words for a save that failed; null after the next pick. */
  failed: string | null;
  note: ReactNode;
  /** A stable hook for the smoke spec. */
  action: string;
  onPick: (picture: string | null) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [unreadable, setUnreadable] = useState(false);
  const read = async (file: File) => {
    setUnreadable(false);
    const picture = await pictureFrom(file, fit, size).catch(() => null);
    if (picture === null) setUnreadable(true);
    else onPick(picture);
  };
  const error = unreadable ? t("settings.picture.unreadable") : failed;
  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      data-picture-choice={action}
      className="space-y-2"
    >
      <p id={`${id}-label`} className="px-4 text-footnote font-semibold text-ink-2">
        {label}
      </p>
      <div className="flex items-center gap-4 card p-4">
        {mark}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            data-action={`${action}-choose`}
            onClick={() => input.current?.click()}
            disabled={saving}
          >
            {chosen ? t("settings.picture.change") : t("settings.picture.choose")}
          </Button>
          {chosen ? (
            <Button
              size="sm"
              data-action={`${action}-remove`}
              onClick={() => onPick(null)}
              disabled={saving}
            >
              {t("settings.picture.remove")}
            </Button>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          data-picture-file={action}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared, so choosing the same file again still reads it.
            event.target.value = "";
            if (file) void read(file);
          }}
        />
      </div>
      <p
        role={error ? "alert" : undefined}
        className={cn("px-4 text-footnote text-pretty", error ? "text-danger" : "text-ink-2")}
      >
        {error ?? note}
      </p>
    </div>
  );
}
