import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowDownToLine } from "lucide-react";
import { useState } from "react";

import { railItem, useRailPlace } from "@/components/shell/rail-item";
import { useDesktopUpdate } from "@/lib/desktop";

import { updateOffer, UpdateSheet } from "./sheet";

/**
 * The desktop app's update, while one waits: a download button in the status blue that opens the
 * update sheet, a row on the page rail over the spend ring from 900 px (named while the rail is
 * open, its icon and tooltip while it is folded) and a round button in the phone home's bar in a
 * narrower window. Nothing in a browser, nor while nothing waits.
 */
export function UpdateButton({ size }: { size: "rail" | "lg" }) {
  const { t } = useTranslation();
  const offer = updateOffer(useDesktopUpdate());
  const [sheet, setSheet] = useState(false);
  const place = useRailPlace();
  if (!offer) return null;
  const label = t("desktop.updates.button", { version: offer.to });
  const named = size === "rail" && place === "frame";
  return (
    <>
      <button
        type="button"
        data-update-open=""
        aria-haspopup="dialog"
        aria-label={label}
        title={named ? undefined : label}
        onClick={() => setSheet(true)}
        className={
          size === "rail" ? railItem(place) : iconButtonVariants({ variant: "raised", size: "lg" })
        }
      >
        <ArrowDownToLine
          strokeWidth={size === "rail" ? 1.8 : 1.85}
          aria-hidden
          className={cn(size === "rail" ? "size-4.5" : "size-5", "flex-none text-info")}
        />
        {named ? <span className="truncate">{label}</span> : null}
      </button>
      <UpdateSheet offer={offer} open={sheet} onOpenChange={setSheet} />
    </>
  );
}
