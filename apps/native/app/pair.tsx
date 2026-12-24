import { type Pairing, pairingLink, readPairingLink } from "@novogent/core/pairing-link";
import { hostOf } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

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
  return pairing ? <Ask pairing={pairing} /> : <Invalid />;
}

const home = () => router.replace("/");

function Invalid() {
  const { t } = useTranslation();
  return (
    <StartPage title={t("phone.pair.used")} titleId="pair-invalid" onBack={home}>
      <Button size="lg" onPress={home}>
        {t("phone.notFound.home")}
      </Button>
    </StartPage>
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
    <StartPage
      title={t("phone.signIn.title", { host })}
      titleId="pair"
      intro={t("phone.pair.body")}
      onBack={busy ? undefined : home}
      backId="pair-cancel"
    >
      {problem ? (
        <Text testID="pair-problem" tone="danger" accessibilityRole="alert">
          {t(`phone.pair.${problem}`, { host })}
        </Text>
      ) : null}
      <Button testID="pair-go" variant="primary" size="lg" busy={busy} onPress={() => void go()}>
        {t("auth.signIn")}
      </Button>
    </StartPage>
  );
}
