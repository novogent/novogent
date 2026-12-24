import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { type ReactNode, useEffect, useEffectEvent } from "react";
import { AppState, Modal, Platform, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

import { Mark } from "@/components/mark";
import { unlock, useAppLock } from "@/lib/app-lock";

/** Covers the whole app, its open sheets included, until the phone knows the person. */
export function LockCover() {
  const { locked } = useAppLock();
  return locked ? (
    <Above>
      <Ask />
    </Above>
  ) : null;
}

function Above({ children }: { children: ReactNode }) {
  if (Platform.OS === "ios") return <FullWindowOverlay>{children}</FullWindowOverlay>;
  return (
    <Modal visible animationType="none" statusBarTranslucent navigationBarTranslucent>
      {children}
    </Modal>
  );
}

function Ask() {
  const { t } = useTranslation();
  const ask = () => void unlock(t("phone.lock.ask"), t("desktopSignIn.cancel"));
  const askNow = useEffectEvent(ask);
  // Asked as soon as the app is in front; the button is for a person who sent the question away.
  useEffect(() => {
    if (AppState.currentState === "active") {
      askNow();
      return;
    }
    const back = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      back.remove();
      askNow();
    });
    return () => back.remove();
  }, []);
  return (
    <View testID="lock" className="flex-1 items-center justify-center gap-6 bg-bg p-6">
      <Mark size={64} />
      <Text accessibilityRole="header" size="large" className="text-center">
        {t("phone.lock.locked")}
      </Text>
      <Button testID="unlock" variant="primary" size="lg" onPress={ask}>
        {t("phone.lock.unlock")}
      </Button>
    </View>
  );
}
