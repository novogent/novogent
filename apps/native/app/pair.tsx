import { type Pairing, pairingLink, readPairingLink } from "@novogent/core/pairing-link";
import { hostOf } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { StartPage } from "@/components/start-page";
import { type PairingProblem, pair } from "@/lib/sign-in";

/**
 * Where a pairing link lands, from the app's own scanner or the phone's camera. Any page or app can
 * open such a link, so it says which workspace it is and signs in only after a press.
 */
export default function Pair() {
  const given = useLocalSearchParams<{ at?: string | string[]; code?: string }>();
  const pairing = readPairingLink(
    pairingLink({ addresses: [given.at ?? []].flat(), code: given.code ?? "" }),
  );
  return <StartPage>{pairing ? <Ask pairing={pairing} /> : <Invalid />}</StartPage>;
}

const home = () => router.replace("/");

function Invalid() {
  const { t } = useTranslation();
  return (
    <>
      <Text testID="pair-invalid" accessibilityRole="header" size="large">
        {t("phone.pair.used")}
      </Text>
      <Button size="lg" onPress={home}>
        {t("phone.notFound.home")}
      </Button>
    </>
  );
}

function Ask({ pairing }: { pairing: Pairing }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PairingProblem>();
  const host = hostOf(pairing.addresses[0] ?? "");
  const go = async () => {
    setBusy(true);
    setProblem(undefined);
    const failed = await pair(pairing);
    setBusy(false);
    if (failed) setProblem(failed);
    else home();
  };
  return (
    <>
      <View className="gap-2">
        <Text testID="pair" accessibilityRole="header" size="large">
          {t("phone.signIn.title", { host })}
        </Text>
        <Text tone="ink-2">{t("phone.pair.body")}</Text>
      </View>
      {problem ? (
        <Text testID="pair-problem" tone="danger" accessibilityRole="alert">
          {t(`phone.pair.${problem}`, { host })}
        </Text>
      ) : null}
      <View className="gap-3">
        <Button testID="pair-go" variant="primary" size="lg" busy={busy} onPress={() => void go()}>
          {t("auth.signIn")}
        </Button>
        <Button testID="pair-cancel" size="lg" disabled={busy} onPress={home}>
          {t("desktopSignIn.cancel")}
        </Button>
      </View>
    </>
  );
}
