import { needsNewSignIn } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { useQuery } from "@tanstack/react-query";

import { LockSwitch } from "@/components/lock-switch";
import { AuthenticatorSection } from "@/components/security/authenticator";
import { ConfirmIdentity } from "@/components/security/confirm-identity";
import { DevicesSection } from "@/components/security/devices";
import { PairPhoneSection } from "@/components/security/pair-phone";
import { PasskeysSection } from "@/components/security/passkeys";
import { PasswordSection } from "@/components/security/password";
import { phoneToken, useDevices } from "@/components/security/queries";
import { SettingsPage } from "@/components/settings/settings-page";
import { useSession } from "@/lib/session";

/**
 * This phone's lock, then the person's own ways in and signed-in devices. The server lists devices
 * only for a recent sign-in, so a refused list asks the person to confirm it is them first.
 */
export default function Security() {
  const { t } = useTranslation();
  const { workspace, person } = useSession();
  const devices = useDevices();
  const current = useQuery({
    queryKey: ["auth", "phone-token"],
    queryFn: () => phoneToken(workspace.id),
  });

  return (
    <SettingsPage title={t("security.title")}>
      <LockSwitch />
      {devices.isPending ? (
        <ListSkeleton rows={3} />
      ) : needsNewSignIn(devices.error) ? (
        <ConfirmIdentity email={person.email} />
      ) : devices.isError ? (
        <LoadError message={t("security.loadFailed")} onRetry={() => void devices.refetch()} />
      ) : (
        <>
          <PasskeysSection />
          <PasswordSection email={person.email} />
          <AuthenticatorSection email={person.email} />
          <PairPhoneSection devices={devices.data} />
          <DevicesSection devices={devices.data} current={current.data ?? null} />
        </>
      )}
    </SettingsPage>
  );
}
