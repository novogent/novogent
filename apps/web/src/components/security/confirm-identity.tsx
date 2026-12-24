import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useState } from "react";

import { noteLanguageOf, syncDevice } from "@/components/notifications/device";
import { authClient } from "@/lib/auth-client";
import { errorCodeOf, errorKey } from "@novogent/core/queries";
import { passkeysWorkHere } from "@/lib/passkeys";

import { AUTH_KEY } from "./queries";

/**
 * Asks the person to sign in again, in place, before they manage passkeys, the password and
 * devices: better-auth allows those only for a recent sign-in. The new sign-in replaces the old
 * one, which is then closed, so the device list does not show this device twice.
 */
export function ConfirmIdentity({
  email,
  oldToken,
  onConfirmed,
}: {
  email: string;
  oldToken: string | null;
  onConfirmed?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [passkeys] = useState(passkeysWorkHere);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof errorKey> | null>(null);

  const confirmed = async () => {
    // This browser's notifications belong to the old sign-in: move them to the new one before
    // closing it, or closing it would forget this browser.
    await syncDevice(noteLanguageOf(i18n.language), t("notifications.settings.unknownDevice"));
    if (oldToken) await authClient.revokeSession({ token: oldToken }).catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: AUTH_KEY });
    onConfirmed?.();
  };

  const run = async (signIn: () => Promise<{ error: object | null }>) => {
    setFailure(null);
    setBusy(true);
    const { error } = await signIn();
    setBusy(false);
    if (!error) {
      setPassword("");
      await confirmed();
      return;
    }
    const code = errorCodeOf(error);
    // The email is not on screen here, so a wrong password is told as just that.
    setFailure(code === "INVALID_EMAIL_OR_PASSWORD" ? "errors.wrongPassword" : errorKey(code));
  };

  return (
    <section aria-labelledby="confirm-identity" className="space-y-4 card p-5">
      <div className="space-y-1">
        <h2 id="confirm-identity" className="text-body font-semibold">
          {t("security.confirm.title")}
        </h2>
        <p className="text-subhead text-pretty text-ink-2">{t("security.confirm.body")}</p>
      </div>
      {passkeys ? (
        <Button
          variant="primary"
          size="lg"
          disabled={busy}
          onClick={() => void run(() => authClient.signIn.passkey())}
          icon={<KeyRound aria-hidden />}
        >
          {t("security.confirm.passkey")}
        </Button>
      ) : null}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (password) void run(() => authClient.signIn.email({ email, password }));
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
        <Button size="lg" type="submit" disabled={busy || !password}>
          {busy ? t("security.confirm.working") : t("security.confirm.submit")}
        </Button>
      </form>
    </section>
  );
}
