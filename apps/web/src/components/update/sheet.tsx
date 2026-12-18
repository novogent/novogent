import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState } from "react";
import { createPortal } from "react-dom";

import { Sheet } from "@/components/bot-page/sheet";
import { Notice } from "@/components/states";
import { installUpdate, type UpdateStatus } from "@/lib/desktop";

/**
 * What the desktop app offers to install: its own update once `ready`, which also updates this
 * computer's Novogent when one is installed (`server`), else this computer's Novogent alone when it
 * runs an older build than the app carries.
 */
export type UpdateOffer =
  | { kind: "app"; from: string; to: string; server: boolean }
  | { kind: "local"; from: string; to: string };

/** The update the desktop app offers, or null when nothing waits or in a browser. */
export function updateOffer(status: UpdateStatus | null): UpdateOffer | null {
  if (!status) return null;
  if (status.phase === "ready" && status.next)
    return { kind: "app", from: status.version, to: status.next, server: status.installed };
  if (status.local) return { kind: "local", from: status.local.from, to: status.local.to };
  return null;
}

/**
 * What installing the offered update does, with "Update now" and "Later". Once the install starts
 * the page goes away (the app restarts, or the window turns to the installer page), so the button
 * stays busy; it comes back only when there was nothing to install or the install did not start.
 * It lives at the end of the body: inside the rail it would take the rail's dark palette in either
 * theme.
 */
export function UpdateSheet({
  offer,
  open,
  onOpenChange,
}: {
  offer: UpdateOffer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<"nothing" | "failed" | null>(null);
  // The server restarts on this update, so Novogent is away for a while and What's new follows.
  const server = offer.kind === "local" || offer.server;

  const change = (next: boolean) => {
    if (!next) setProblem(null);
    onOpenChange(next);
  };
  const install = async () => {
    if (!installUpdate || pending) return;
    setPending(true);
    setProblem(null);
    try {
      if (await installUpdate()) return;
      setProblem("nothing");
    } catch {
      setProblem("failed");
    }
    setPending(false);
  };

  return createPortal(
    <Sheet
      open={open}
      onOpenChange={change}
      title={
        offer.kind === "app"
          ? t("desktop.updates.readyTitle", { version: offer.to })
          : t("desktop.updates.localTitle")
      }
      description={
        <span data-update-versions className="tabular-nums">
          {t("desktop.updates.versions", { from: offer.from, to: offer.to })}
        </span>
      }
      footer={
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            size="lg"
            data-update-install=""
            busy={pending}
            onClick={() => void install()}
          >
            {t("desktop.updates.install")}
          </Button>
          <Button variant="quiet" className="w-full" onClick={() => change(false)}>
            {t("desktop.updates.later")}
          </Button>
        </div>
      }
    >
      <div data-update-sheet={offer.to} className="space-y-3 text-subhead text-pretty">
        <p>{offer.kind === "app" ? t("desktop.updates.restart") : t("desktop.updates.local")}</p>
        {offer.kind === "app" && offer.server ? <p>{t("desktop.updates.server")}</p> : null}
        {server ? <p>{t("desktop.updates.away")}</p> : null}
        {server ? <p className="text-ink-2">{t("desktop.updates.whatsNew")}</p> : null}
        {problem === "failed" ? (
          <Notice tone="danger">{t("desktop.updates.startFailed")}</Notice>
        ) : problem === "nothing" ? (
          <Notice role="status">{t("desktop.updates.nothing")}</Notice>
        ) : null}
      </div>
    </Sheet>,
    document.body,
  );
}
