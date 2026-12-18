import { DESKTOP_CLIENT_ID } from "@novogent/api/schemas/access";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Globe } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { authClient } from "@/lib/auth-client";
import type { DesktopBridge } from "@/lib/desktop";

const GRANT = "urn:ietf:params:oauth:grant-type:device_code";
/** What the server adds to the wait when it is asked too often (RFC 8628). */
const SLOW_DOWN_MS = 5_000;

/** A sign-in code as people read and compare it: two groups of four. */
export function formatUserCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

type Step =
  | { kind: "idle" }
  | { kind: "starting" }
  | { kind: "waiting"; userCode: string; path: string }
  | { kind: "ended"; reason: "denied" | "expired" | "failed" };

const ENDED = {
  denied: "desktopSignIn.denied",
  expired: "desktopSignIn.expired",
  failed: "desktopSignIn.failed",
} as const;

const oauthError = (error: object | null): string | undefined => {
  const code: unknown = error ? Reflect.get(error, "error") : undefined;
  return typeof code === "string" ? code : undefined;
};

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * The desktop app's way in: passkeys do not work in its window, so it opens this Novogent's
 * approval page in the person's browser, shows the code to compare, and waits for the approval.
 */
export function BrowserSignIn({
  bridge,
  onSignedIn,
}: {
  bridge: Pick<DesktopBridge, "openInBrowser">;
  onSignedIn: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  // Each start gets a number; a newer start, a cancel or leaving the page stops the older wait.
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  const start = async () => {
    const id = ++run.current;
    const current = () => id === run.current;
    setStep({ kind: "starting" });
    const { data, error } = await authClient.device.code({ client_id: DESKTOP_CLIENT_ID });
    if (!current()) return;
    if (error || !data) {
      setStep({ kind: "ended", reason: "failed" });
      return;
    }
    const page = new URL(data.verification_uri_complete ?? data.verification_uri);
    const path = `${page.pathname}${page.search}`;
    bridge.openInBrowser(path);
    setStep({ kind: "waiting", userCode: data.user_code, path });

    let interval = data.interval * 1000;
    const deadline = Date.now() + data.expires_in * 1000;
    while (current()) {
      await wait(interval);
      if (!current()) return;
      if (Date.now() > deadline) {
        setStep({ kind: "ended", reason: "expired" });
        return;
      }
      const answer = await authClient.device.token({
        grant_type: GRANT,
        device_code: data.device_code,
        client_id: DESKTOP_CLIENT_ID,
      });
      if (!current()) return;
      if (!answer.error) {
        await onSignedIn();
        return;
      }
      const code = oauthError(answer.error);
      if (code === "slow_down") interval += SLOW_DOWN_MS;
      else if (code === "access_denied") setStep({ kind: "ended", reason: "denied" });
      else if (code === "expired_token") setStep({ kind: "ended", reason: "expired" });
      // Anything else, a dropped connection included, waits for the next turn.
      if (code === "access_denied" || code === "expired_token") return;
    }
  };

  if (step.kind === "waiting") {
    return (
      <section aria-labelledby="browser-waiting" className="space-y-4 card p-5">
        <div className="space-y-1">
          <h2 id="browser-waiting" className="text-body font-semibold">
            {t("desktopSignIn.waitingTitle")}
          </h2>
          <p role="status" className="text-subhead text-pretty text-ink-2">
            {t("desktopSignIn.waitingBody")}
          </p>
        </div>
        <p className="text-center">
          <span className="sr-only">{t("desktopSignIn.code")} </span>
          <output id="desktop-code" className="font-mono text-title tracking-code tabular-nums">
            {formatUserCode(step.userCode)}
          </output>
        </p>
        <Button size="lg" name="open-again" onClick={() => bridge.openInBrowser(step.path)}>
          {t("desktopSignIn.openAgain")}
        </Button>
        <Button
          variant="quiet"
          name="cancel"
          onClick={() => {
            run.current += 1;
            setStep({ kind: "idle" });
          }}
          className="mx-auto flex"
        >
          {t("desktopSignIn.cancel")}
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        variant="primary"
        size="lg"
        name="browser"
        onClick={() => void start()}
        busy={step.kind === "starting"}
        icon={<Globe aria-hidden />}
      >
        {step.kind === "starting"
          ? t("desktopSignIn.starting")
          : step.kind === "ended"
            ? t("desktopSignIn.tryAgain")
            : t("desktopSignIn.withBrowser")}
      </Button>
      {step.kind === "ended" ? (
        <p
          role="alert"
          data-error={ENDED[step.reason]}
          className="rounded-xl bg-danger-soft px-4 py-3 text-subhead text-pretty"
        >
          {t(ENDED[step.reason])}
        </p>
      ) : (
        <p className="text-center text-footnote text-ink-2">{t("desktopSignIn.withBrowserHint")}</p>
      )}
    </div>
  );
}
