import { qrCode } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { RotateCw } from "lucide-react";
import { useMemo, type ReactNode } from "react";

const QUIET = 2;

/**
 * A QR code a phone camera reads: dark modules on a light ground in both themes (the light theme's
 * elevated white, the dark theme's ink), with a small quiet zone. `dimmed` shows an expired code.
 */
export function QrCode({
  value,
  size,
  dimmed = false,
  label,
}: {
  value: string;
  size: number;
  dimmed?: boolean;
  /** What it is, where it is not for a messaging app. */
  label?: string;
}) {
  const { t } = useTranslation();
  const code = useMemo(() => qrCode(value), [value]);
  const box = code.size + QUIET * 2;
  return (
    <svg
      data-qr
      viewBox={`${-QUIET} ${-QUIET} ${box} ${box}`}
      width={size}
      height={size}
      role="img"
      aria-label={label ?? t("messaging.code.qr")}
      shapeRendering="crispEdges"
      className={`block animate-fade rounded-xl bg-elevated transition-[opacity,filter] duration-300 dark:bg-ink ${dimmed ? "opacity-30 blur-[3px]" : ""}`}
    >
      <path d={code.path} className="fill-ink dark:fill-bg" />
    </svg>
  );
}

/**
 * A setup's code in its frame, as every screen that links a messaging app shows it: the code, or
 * `face` with a getting-ready line until there is one, and over an expired code the button that
 * gets a new one.
 */
export function CodeFrame({
  qr,
  size,
  expired,
  face,
  onNewCode,
  className,
}: {
  qr: string | null;
  size: number;
  expired: boolean;
  face: ReactNode;
  onNewCode: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "relative mx-auto w-fit rounded-3xl p-2 ring-[0.5px] ring-line-strong",
        className,
      )}
    >
      {qr ? (
        <QrCode value={qr} size={size} dimmed={expired} />
      ) : (
        <div
          className="flex flex-col items-center justify-center card"
          style={{ width: size, height: size }}
        >
          {face}
          {!expired ? (
            <span role="status" className="mt-3 text-footnote">
              <span className="text-shimmer">{t("messaging.code.gettingReady")}</span>
            </span>
          ) : null}
        </div>
      )}
      {expired ? (
        <div className="absolute inset-0 grid place-items-center">
          <Button
            data-new-code
            onClick={onNewCode}
            icon={<RotateCw strokeWidth={2.25} aria-hidden />}
            className="bg-ink text-bg hover:bg-ink/88"
          >
            {t("messaging.code.newCode")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
