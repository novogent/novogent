import { type Pairing, pairingLink, readPairingLink } from "@novogent/core/pairing-link";
import { hostOf } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { StartPage } from "@/components/start-page";
import { findServer } from "@/lib/server";
import { type PairingProblem, pair } from "@/lib/sign-in";

/**
 * Where a pairing link lands, from the app's own scanner or the phone's camera. Any page or app can
 * open such a link, so it says which workspace answers and signs in there only after a press.
 */
export default function Pair() {
  const given = useLocalSearchParams<{ at?: string | string[]; code?: string }>();
  const pairing = readPairingLink(
    pairingLink({ addresses: [given.at ?? []].flat(), code: given.code ?? "" }),
  );
  return pairing ? <Ask key={pairing.code} pairing={pairing} /> : <Invalid />;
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
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState<PairingProblem>();
  /** The address that answers, which is the one named and signed in at. */
  const [origin, setOrigin] = useState<string>();
  const host = hostOf(origin ?? pairing.addresses[0] ?? "");
  const [addresses] = useState(pairing.addresses);
  const look = useCallback(async () => {
    const found = await findServer(addresses);
    setBusy(false);
    if (found.ok) setOrigin(found.origin);
    else setProblem("unreachable");
  }, [addresses]);
  useEffect(() => void look(), [look]);
  const go = async () => {
    setBusy(true);
    setProblem(undefined);
    if (!origin) return look();
    const failed = await pair(pairing, origin);
    setBusy(false);
    if (failed) setProblem(failed);
    else home();
  };
  return (
    <StartPage
      title={t("phone.signIn.title", { host })}
      titleId="pair"
      intro={t("phone.pair.body")}
      onBack={busy && origin ? undefined : home}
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
