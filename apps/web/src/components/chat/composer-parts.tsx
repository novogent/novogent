import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUp, Square } from "lucide-react";
import type { ReactNode } from "react";

/**
 * How a composer stands. `stacked` is a wide chat's: a grey box in the white panel with the field
 * over a row of tools that ends in the black Send pill. `pill` is a phone's: one white pill over
 * the thread with "+", the field and a round button.
 */
export type ComposerLayout = "stacked" | "pill";

/** A name short enough for the field's hint to show whole on a phone. */
export const shortName = (name: string): string =>
  name.length > 22 ? `${name.slice(0, 21)}…` : name;

/** Lines a field grows to before it scrolls, at its 24 px line. */
export const FIELD_LINES = 8;
export const FIELD_LINE_PX = 24;
/** The pill's field pads 10 px above and below its line to stand 44 px tall beside its buttons. */
export const FIELD_PAD_PX = { stacked: 0, pill: 20 } as const;

/**
 * How the wide box's row gives way as the box narrows (a chat beside its side panel, a split pane),
 * whatever the window's width: under 30rem the chips keep only their icon, under 24rem Send and Stop
 * keep only theirs, under 22rem the chips fold into "+", which carries a dot for what they showed,
 * and under 19rem the context ring goes. Each width is the row's measured need in rem.
 */
export const ROOM = {
  chipWords: "@max-[30rem]/composer:sr-only",
  sendWords: "@max-[24rem]/composer:sr-only",
  sendIcon: "hidden @max-[24rem]/composer:block",
  chips: "contents @max-[22rem]/composer:hidden",
  chipsDot: "hidden @max-[22rem]/composer:block",
  meter: "contents @max-[19rem]/composer:hidden",
} as const;

/** The composer's box; the phone's pill rounds fully while it holds one line and nothing else. */
export function composerBox(layout: ComposerLayout, tall: boolean, working: boolean): string {
  return cn(
    "relative flex flex-col bg-elevated ring-1 ring-transparent ring-inset focus-within:ring-line-strong",
    layout === "stacked"
      ? "@container/composer gap-3 rounded-3xl pt-3.5 pe-3 pb-3 ps-4.5"
      : cn("p-2 shadow-float", tall ? "gap-2 rounded-3xl" : "rounded-full"),
    working && "chat-rim",
  );
}

/** The field's own box, which the group's tinted mirror repeats exactly. */
export function composerField(layout: ComposerLayout): string {
  return cn(
    "w-full resize-none text-body leading-6 break-words",
    layout === "stacked" ? "p-0 compact:text-title" : "px-1 py-2.5",
  );
}

/** The row under a stacked field, or the pill itself around its field. */
export function composerRow(layout: ComposerLayout): string {
  return layout === "stacked" ? "flex items-center gap-1.5" : "flex items-end gap-2";
}

/**
 * A round tool of the composer's row: `raised` is "+" (white in the wide box, grey in the pill),
 * `plain` a quiet one, `lime` the microphone and `ink` the phone's send and stop.
 */
export function composerTool(
  layout: ComposerLayout,
  look: "raised" | "plain" | "lime" | "ink",
): string {
  return cn(
    "pressable relative grid flex-none place-items-center rounded-full transition-colors duration-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5",
    look === "lime" || look === "ink" || layout === "pill"
      ? "size-11"
      : "size-10 pointer-coarse:size-11",
    look === "raised" &&
      (layout === "stacked"
        ? "bg-bg text-ink hover:text-ink-2 data-popup-open:text-ink-2"
        : "bg-fill-1 text-ink hover:bg-fill-2 data-popup-open:bg-fill-2"),
    look === "plain" && "text-ink-2 hover:bg-fill-2 hover:text-ink data-popup-open:bg-fill-2",
    look === "lime" && "bg-highlight text-highlight-ink",
    look === "ink" && "bg-ink text-bg",
  );
}

/** The chevron that opens the ways to send, inside the Send pill. */
export const SEND_MENU =
  "pressable flex h-full flex-none items-center rounded-e-full ps-2.5 pe-3 data-popup-open:bg-bg/15 [&_svg]:size-4";

/**
 * The wide composer's black pill: Send (an arrow in a narrow box, `ROOM`), then a divider and `menu`
 * (the chevron with the ways to send). `way` names what Send does now when it is not a plain send.
 */
export function SendPill({
  disabled,
  way,
  menu,
  id,
}: {
  disabled: boolean;
  way?: string;
  menu?: ReactNode;
  id?: string;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex h-11 flex-none items-center rounded-full bg-ink text-bg">
      <button
        id={id}
        type="submit"
        disabled={disabled}
        title={way}
        className={cn(
          "pressable h-full rounded-s-full ps-4.5 text-subhead font-medium compact:text-title disabled:text-bg/55",
          menu ? "pe-3.5" : "rounded-e-full pe-4.5",
        )}
      >
        <ArrowUp aria-hidden strokeWidth={2.25} className={cn("size-5", ROOM.sendIcon)} />
        <span className={ROOM.sendWords}>{t("chat.send")}</span>
        {way ? <span className="sr-only">: {way}</span> : null}
      </button>
      {menu ? (
        <>
          <span aria-hidden className="h-4.5 w-px bg-current opacity-30" />
          {menu}
        </>
      ) : null}
    </span>
  );
}

/** The phone's round send, an arrow on the ink. */
export function SendDisc({
  disabled,
  label,
  id,
}: {
  disabled: boolean;
  label: string;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="submit"
      disabled={disabled}
      aria-label={label}
      title={label}
      className={composerTool("pill", "ink")}
    >
      <ArrowUp aria-hidden strokeWidth={2.25} />
    </button>
  );
}

/** Stops the work under way: the pill's place in the wide box, a round button on a phone. */
export function StopButton({
  layout,
  label,
  onStop,
  id,
}: {
  layout: ComposerLayout;
  label: string;
  onStop: () => void;
  id: string;
}) {
  const { t } = useTranslation();
  return layout === "stacked" ? (
    <button
      id={id}
      type="button"
      onClick={onStop}
      aria-label={label}
      title={label}
      className="pressable flex h-11 flex-none items-center gap-2 rounded-full bg-ink ps-4 pe-4.5 text-subhead font-medium text-bg compact:text-title"
    >
      <Square aria-hidden className="size-3 fill-current" />
      <span className={ROOM.sendWords}>{t("chat.stop")}</span>
    </button>
  ) : (
    <button
      id={id}
      type="button"
      onClick={onStop}
      aria-label={label}
      title={label}
      className={composerTool("pill", "ink")}
    >
      <Square aria-hidden className="size-3.5! fill-current" />
    </button>
  );
}
