import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { errorCodeOf, errorKey, useCodeStep, useRefreshAuth } from "@novogent/core/queries";
import { KeyRound } from "lucide-react";
import { useState } from "react";

import { CodeForm } from "@/components/code-form";
import { asksForCode, authClient } from "@/lib/auth-client";
import { passkeysWorkHere } from "@/lib/passkeys";

import { useNewSignIn, verifySignInCode } from "./queries";

/**
 * Asks the person to sign in again, in place, before they manage passkeys, the password and
 * devices: better-auth allows those only for a recent sign-in. The new sign-in replaces the old
 * one, which is then closed, so the device list does not show this device twice.
 */
export function ConfirmIdentity({
  email,
  oldToken,
  bare = false,
  onConfirmed,
}: {
  email: string;
  oldToken: string | null;
  /** Without a card of its own, on a page that is one. */
  bare?: boolean;
  onConfirmed?: () => void;
}) {
  const { t } = useTranslation();
  const newSignIn = useNewSignIn();
  const refresh = useRefreshAuth();
  const [passkeys] = useState(passkeysWorkHere);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof errorKey> | null>(null);
  const [askCode, setAskCode] = useState(false);

  const confirmed = async () => {
    // This browser's notifications belong to the old sign-in: move them to the new one before
    // closing it, or closing it would forget this browser.
    await newSignIn();
    if (oldToken) await authClient.revokeSession({ token: oldToken }).catch(() => undefined);
    await refresh();
    onConfirmed?.();
  };

  const step = useCodeStep({
    verify: verifySignInCode,
    onDone: confirmed,
    onEnded: (problem) => {
      setFailure(problem);
      setAskCode(false);
    },
  });

  const run = async (signIn: () => Promise<{ data?: object | null; error: object | null }>) => {
    setFailure(null);
    setBusy(true);
    const { data, error } = await signIn();
    setBusy(false);
    if (!error) {
      setPassword("");
      if (asksForCode(data ?? null)) {
        setAskCode(true);
        return;
      }
      authClient.$store.notify("$sessionSignal");
      await confirmed();
      return;
    }
    const code = errorCodeOf(error);
    // The email is not on screen here, so a wrong password is told as just that.
    setFailure(code === "INVALID_EMAIL_OR_PASSWORD" ? "errors.wrongPassword" : errorKey(code));
  };

  return (
    <section
      aria-labelledby="confirm-identity"
      className={bare ? "space-y-4" : "space-y-4 card p-5"}
    >
      <div className="space-y-1">
        <h2 id="confirm-identity" className="text-body font-semibold">
          {t("security.confirm.title")}
        </h2>
        <p className="text-subhead text-pretty text-ink-2">
          {t(
            !askCode
              ? "security.confirm.body"
              : step.backup
                ? "auth.code.backupBody"
                : "auth.code.body",
          )}
        </p>
      </div>
      {askCode ? <CodeForm step={step} signIn /> : null}
      {passkeys && !askCode ? (
        <Button
          variant="primary"
          size="form"
          disabled={busy}
          onClick={() => void run(() => authClient.signIn.passkey())}
          icon={<KeyRound aria-hidden />}
        >
          {t("security.confirm.passkey")}
        </Button>
      ) : null}
      <form
        hidden={askCode}
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!password) return;
          // While the code is asked for this browser has no session, which the pages around this one
          // would take for a sign-out: they learn of the new session once there is one.
          void run(() =>
            authClient.signIn.email({ email, password, fetchOptions: { disableSignal: true } }),
          );
        }}
      >
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <Field label={t("security.confirm.password")} error={failure ? t(failure) : null}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              name="current-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
            />
          )}
        </Field>
        <Button size="form" type="submit" disabled={busy || !password}>
          {busy ? t("security.confirm.working") : t("security.confirm.submit")}
        </Button>
      </form>
    </section>
  );
}
