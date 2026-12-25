import type { AvailableComputer } from "@novogent/api/schemas/computer";
import { useComputerStill } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { EyeOff, Maximize2, Monitor } from "lucide-react";

/**
 * The computer's screen, small: a still that refreshes every two seconds while the Bot has it, a
 * quiet hidden notice while a person has it (Hermes sends no picture then), and nothing but the
 * screen's shape while it is off. Pressing it opens the live view when the computer is on.
 */
export function ComputerPreview({
  botId,
  name,
  status,
  onOpen,
  tag,
}: {
  botId: string;
  name: string;
  status: AvailableComputer;
  onOpen?: () => void;
  /** The words on the picture's tag: the state, or "Live". */
  tag: string;
}) {
  const { t } = useTranslation();
  const watching = status.running && status.control === "bot";
  const still = useComputerStill(botId, watching);
  const picture = watching ? still : null;
  const hidden = status.running && status.control !== "bot";
  const body = (
    <>
      {picture ? (
        <img
          src={picture}
          alt={t("computer.preview.alt", { name })}
          draggable={false}
          className="block size-full animate-fade object-cover select-none"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center px-6 text-center text-footnote text-ink-2">
          {hidden ? (
            <span className="flex max-w-72 flex-col items-center gap-2">
              <EyeOff className="size-6" aria-hidden />
              {t("computer.preview.hidden")}
            </span>
          ) : status.running ? (
            t("computer.preview.waiting")
          ) : (
            <Monitor className="size-8 text-ink-3" aria-hidden />
          )}
        </span>
      )}
      <span className="pointer-events-none absolute inset-0 rounded-lg ring-[0.5px] ring-line-strong ring-inset" />
      {/* The state is the page's heading too, so the tag is for the eye only. */}
      <span
        aria-hidden
        className="glass pointer-events-none absolute bottom-2.5 start-2.5 flex h-7 max-w-[calc(100%-20px)] items-center gap-1.5 rounded-full px-2.5 text-caption font-medium"
      >
        {status.running ? (
          <span
            className={`size-2 shrink-0 rounded-full ${watching ? "bg-success" : "bg-warning"}`}
          />
        ) : null}
        <span className="truncate">{tag}</span>
      </span>
    </>
  );
  // The button holds no text of its own, so its name is only what it does; the notices stay
  // readable beside it.
  return (
    <div
      className="relative w-full overflow-hidden rounded-lg bg-sunken"
      style={{ aspectRatio: `${status.size.width} / ${status.size.height}` }}
    >
      {body}
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={t("computer.preview.open", { name })}
          title={t("computer.preview.open", { name })}
          className="pressable absolute inset-0 rounded-lg focus-visible:-outline-offset-2"
        >
          <span className="glass absolute top-2.5 end-2.5 grid size-8 place-items-center rounded-full">
            <Maximize2 className="size-3.5" aria-hidden />
          </span>
        </button>
      ) : null}
    </div>
  );
}
