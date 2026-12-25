import { useTranslation } from "@novogent/i18n";
import { ArrowDown } from "lucide-react";

/**
 * Takes the reader back to a conversation's newest line. It floats above its dock, which has to be
 * positioned, so showing or hiding it never resizes the conversation and moves no line on screen.
 * `z-2` keeps it over the thread's own raised parts and under a list the composer opens.
 */
export function LatestButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      className="glass pressable absolute inset-x-0 bottom-full z-2 mx-auto mb-4 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-4 text-footnote font-medium shadow-float"
    >
      <ArrowDown aria-hidden className="size-4" />
      {t("chat.latest")}
    </button>
  );
}
