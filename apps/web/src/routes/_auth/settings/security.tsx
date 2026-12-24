import { needsNewSignIn } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { AuthenticatorSection } from "@/components/security/authenticator";
import { ConfirmIdentity } from "@/components/security/confirm-identity";
import { DevicesSection } from "@/components/security/devices";
import { PairPhoneSection } from "@/components/security/pair-phone";
import { PasskeysSection } from "@/components/security/passkeys";
import { PasswordSection } from "@/components/security/password";
import { useDevices } from "@/components/security/queries";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton, LoadError } from "@/components/states";
import { authClient } from "@/lib/auth-client";

export const Route = createFileRoute("/_auth/settings/security")({
  component: SecurityScreen,
});

/**
 * The person's own ways in and signed-in devices. better-auth lists devices only for a recent
 * sign-in, so a refused list asks the person to confirm it is them before anything else shows.
 */
function SecurityScreen() {
  const { t } = useTranslation();
  const session = authClient.useSession();
  const devices = useDevices();
  const email = session.data?.user.email ?? "";
  const current = session.data?.session.token ?? null;
  const stale = needsNewSignIn(devices.error);

  return (
    <SettingsPage title={t("security.title")}>
      {devices.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : stale ? (
        <ConfirmIdentity email={email} oldToken={current} />
      ) : devices.isError ? (
        <LoadError
          message={t("security.loadFailed")}
          retry={t("common.retry")}
          onRetry={() => void devices.refetch()}
        />
      ) : (
        <>
          <PasskeysSection />
          <PasswordSection email={email} />
          <AuthenticatorSection email={email} />
          <PairPhoneSection devices={devices.data} />
          <DevicesSection devices={devices.data} current={current} />
        </>
      )}
    </SettingsPage>
  );
}
