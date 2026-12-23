import { hostOf, parseServerAddress } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCSSVariable, withUniwind } from "uniwind";

import { Mark } from "@/components/mark";
import {
  findServer,
  forgetAddress,
  type Read,
  readFit,
  storeAddress,
  storedAddress,
} from "@/lib/server";

const Page = withUniwind(KeyboardAwareScrollView);

/** The app's first screen: which Novogent this phone opens. */
export default function Start() {
  const [address, setAddress] = useState(storedAddress);
  const insets = useSafeAreaInsets();
  return (
    <Page
      className="flex-1 bg-bg"
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 24,
      }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
    >
      <View className="w-full max-w-md gap-6 self-center px-6">
        <Mark size={64} />
        {address === null ? (
          <AddressForm onFound={setAddress} />
        ) : (
          <Workspace key={address} origin={address} onLeave={() => setAddress(null)} />
        )}
      </View>
    </Page>
  );
}

function AddressForm({ onFound }: { onFound: (origin: string) => void }) {
  const { t } = useTranslation();
  const placeholder = useCSSVariable("--color-ink-3");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const connect = async () => {
    if (busy) return;
    const parsed = parseServerAddress(text);
    if (!parsed.ok) {
      setProblem(t(`desktop.setup.${parsed.problem === "insecure" ? "insecure" : "invalid"}`));
      return;
    }
    setBusy(true);
    setProblem(undefined);
    const found = await findServer(parsed.candidates);
    if (found.ok) {
      await storeAddress(found.origin);
      onFound(found.origin);
      return;
    }
    setBusy(false);
    setProblem(t(`desktop.setup.${found.problem}`, { host: hostOf(parsed.candidates[0] ?? text) }));
  };

  return (
    <>
      <View className="gap-2">
        <Text accessibilityRole="header" className="text-large text-ink">
          {t("desktop.setup.title")}
        </Text>
        <Text className="text-body text-ink-2">{t("desktop.setup.intro")}</Text>
      </View>
      <View className="gap-2">
        <Text className="text-subhead text-ink">{t("desktop.setup.label")}</Text>
        <TextInput
          testID="address"
          accessibilityLabel={t("desktop.setup.label")}
          className="min-h-control-lg rounded-lg border border-field-line bg-field px-4 text-body text-ink"
          placeholder={t("desktop.setup.placeholder")}
          placeholderTextColor={String(placeholder)}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => void connect()}
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="url"
          returnKeyType="go"
          submitBehavior="submit"
        />
        {problem === undefined ? (
          <Text className="text-footnote text-ink-3">{t("desktop.setup.hint")}</Text>
        ) : (
          <Text
            testID="problem"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="text-footnote text-danger"
          >
            {problem}
          </Text>
        )}
      </View>
      <Pressable
        testID="connect"
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={() => void connect()}
        className="min-h-control-lg items-center justify-center rounded-full bg-accent px-4 active:opacity-80"
      >
        <Text className="text-body font-medium text-accent-ink">
          {t(busy ? "desktop.setup.connecting" : "desktop.setup.connect")}
        </Text>
      </Pressable>
    </>
  );
}

/** Asks whether the app and the workspace fit before anything else goes to its server. */
function Workspace({ origin, onLeave }: { origin: string; onLeave: () => void }) {
  const { t } = useTranslation();
  const [read, setRead] = useState<Read>();
  const host = hostOf(origin);

  useEffect(() => {
    if (read !== undefined) return;
    let left = false;
    void readFit(origin).then((found) => left || setRead(found));
    return () => {
      left = true;
    };
  }, [read, origin]);

  if (read === undefined)
    return (
      <Text accessibilityLiveRegion="polite" className="text-body text-ink-2">
        {t("desktop.setup.connecting")}
      </Text>
    );
  const { fit, way } = read;
  const said = {
    fits: { title: t("phone.start.connected", { host }), body: undefined },
    unreachable: {
      title: t("desktop.setup.offlineTitle"),
      body: t("phone.start.offline", { host }),
    },
    serverTooOld: {
      title: t("phone.start.serverTooOld.title"),
      body: t("phone.start.serverTooOld.body", { host }),
    },
    appTooOld: {
      title: t("phone.start.appTooOld.title"),
      body: t(`phone.start.appTooOld.${way}`, { host }),
    },
  }[fit];
  return (
    <>
      <View className="gap-2">
        <Text testID={fit} accessibilityRole="header" className="text-large text-ink">
          {said.title}
        </Text>
        {said.body !== undefined && (
          <Text testID={fit === "appTooOld" ? way : undefined} className="text-body text-ink-2">
            {said.body}
          </Text>
        )}
      </View>
      <View className="gap-3">
        {fit !== "fits" && (
          <Pressable
            testID="retry"
            accessibilityRole="button"
            onPress={() => setRead(undefined)}
            className="min-h-control-lg items-center justify-center rounded-full bg-accent px-4 active:opacity-80"
          >
            <Text className="text-body font-medium text-accent-ink">
              {t("desktop.setup.retry")}
            </Text>
          </Pressable>
        )}
        <Pressable
          testID="another"
          accessibilityRole="button"
          onPress={() => void forgetAddress().then(onLeave)}
          className="min-h-control-lg items-center justify-center rounded-full bg-fill-1 px-4 active:opacity-80"
        >
          <Text className="text-body font-medium text-ink">{t("desktop.setup.another")}</Text>
        </Pressable>
      </View>
    </>
  );
}
