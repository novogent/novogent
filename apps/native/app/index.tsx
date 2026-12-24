import { hostOf, parseServerAddress } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { ScanQrCode } from "lucide-react-native";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";

import { LockSwitch } from "@/components/lock-switch";
import { Scanner } from "@/components/scanner";
import { SignIn } from "@/components/sign-in";
import { StartPage } from "@/components/start-page";
import { findServer, type Read, readFit } from "@/lib/server";
import { type Person, readPerson, signOut } from "@/lib/sign-in";
import {
  chooseWorkspace,
  closeWorkspace,
  openWorkspace,
  removeWorkspace,
  useWorkspaces,
  type Workspace,
} from "@/lib/workspaces";

/** The app's first screen: which Novogent this phone opens, and who is signed in there. */
export default function Start() {
  const { open, all } = useWorkspaces();
  return (
    <StartPage>
      {open ? (
        <Opened key={open.id} workspace={open} />
      ) : (
        <>
          {all.length > 0 ? <Known all={all} /> : null}
          <AddressForm />
        </>
      )}
    </StartPage>
  );
}

function AddressForm() {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [scanning, setScanning] = useState(false);
  const [allowed, askForCamera] = useCameraPermissions();

  const scan = async () => {
    const { granted } = allowed?.granted ? allowed : await askForCamera();
    if (granted) setScanning(true);
    else setProblem(t("phone.pair.noCamera"));
  };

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
      openWorkspace(found.origin);
      return;
    }
    setBusy(false);
    setProblem(t(`desktop.setup.${found.problem}`, { host: hostOf(parsed.candidates[0] ?? text) }));
  };

  return (
    <>
      <View className="gap-2">
        <Text accessibilityRole="header" size="large">
          {t("desktop.setup.title")}
        </Text>
        <Text tone="ink-2">{t("desktop.setup.intro")}</Text>
      </View>
      <Field
        testID="address"
        label={t("desktop.setup.label")}
        hint={t("desktop.setup.hint")}
        error={problem}
        placeholder={t("desktop.setup.placeholder")}
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => void connect()}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
        returnKeyType="go"
        submitBehavior="submit"
      />
      <Button
        testID="connect"
        variant="primary"
        size="lg"
        busy={busy}
        onPress={() => void connect()}
      >
        {t(busy ? "desktop.setup.connecting" : "desktop.setup.connect")}
      </Button>
      <Button testID="scan" size="lg" icon={ScanQrCode} disabled={busy} onPress={() => void scan()}>
        {t("phone.pair.scan")}
      </Button>
      <Scanner
        open={scanning}
        onClose={() => setScanning(false)}
        onFound={({ addresses, code }) => {
          setScanning(false);
          router.push({ pathname: "/pair", params: { at: [...addresses], code } });
        }}
      />
    </>
  );
}

/** Asks whether the app and the workspace fit before anything else goes to its server. */
function Opened({ workspace }: { workspace: Workspace }) {
  const { t } = useTranslation();
  const [read, setRead] = useState<Read>();
  const { origin } = workspace;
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
      <Text accessibilityLiveRegion="polite" tone="ink-2">
        {t("desktop.setup.connecting")}
      </Text>
    );
  const { fit, way } = read;
  if (fit === "fits") return <Account workspace={workspace} onLost={() => setRead(undefined)} />;
  const said = {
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
        <Text testID={fit} accessibilityRole="header" size="large">
          {said.title}
        </Text>
        <Text testID={fit === "appTooOld" ? way : undefined} tone="ink-2">
          {said.body}
        </Text>
      </View>
      <View className="gap-3">
        <Button testID="retry" variant="primary" size="lg" onPress={() => setRead(undefined)}>
          {t("desktop.setup.retry")}
        </Button>
        <Another />
      </View>
    </>
  );
}

const Another = () => {
  const { t } = useTranslation();
  return (
    <Button testID="another" size="lg" onPress={closeWorkspace}>
      {t("desktop.setup.another")}
    </Button>
  );
};

/** Who is signed in here, or the ways to sign in. */
function Account({ workspace, onLost }: { workspace: Workspace; onLost: () => void }) {
  const { t } = useTranslation();
  const [person, setPerson] = useState<Person | null>();
  const host = hostOf(workspace.origin);

  useEffect(() => {
    if (person !== undefined) return;
    let left = false;
    const look = async () => {
      const found = await readPerson(workspace);
      if (left) return;
      if (found === "unknown") onLost();
      else setPerson(found);
    };
    void look();
    return () => {
      left = true;
    };
  }, [person, workspace, onLost]);
  // Closed on another device meanwhile: seen as soon as the person comes back to the app.
  useEffect(() => {
    const seen = AppState.addEventListener("change", (state) => {
      if (state === "active") setPerson((known) => (known ? undefined : known));
    });
    return () => seen.remove();
  }, []);

  if (person === undefined)
    return (
      <Text accessibilityLiveRegion="polite" tone="ink-2">
        {t("desktop.setup.connecting")}
      </Text>
    );
  if (person === null)
    return (
      <>
        <SignIn workspace={workspace} onSignedIn={() => setPerson(undefined)} />
        <View className="gap-3">
          <Another />
          <Button
            testID="remove"
            size="lg"
            variant="quietDanger"
            onPress={() => void removeWorkspace(workspace.id)}
          >
            {t("phone.start.remove")}
          </Button>
        </View>
      </>
    );
  return (
    <>
      <View className="gap-2">
        <Text testID="signed-in" accessibilityRole="header" size="large">
          {t("phone.start.signedIn", { name: person.name })}
        </Text>
        <Text tone="ink-2">{t("phone.start.connected", { host })}</Text>
      </View>
      <LockSwitch />
      <View className="gap-3">
        <Another />
        <Button
          testID="sign-out"
          size="lg"
          variant="quietDanger"
          onPress={() => void signOut(workspace).then(() => setPerson(null))}
        >
          {t("auth.signOut")}
        </Button>
      </View>
    </>
  );
}

/** The workspaces this phone knows, each opened with a press. */
function Known({ all }: { all: readonly Workspace[] }) {
  const { t } = useTranslation();
  return (
    <ListGroup title={t("phone.start.workspaces")}>
      {all.map((each) => (
        <Row
          key={each.id}
          testID={`workspace-${hostOf(each.origin)}`}
          title={hostOf(each.origin)}
          opens
          onPress={() => chooseWorkspace(each.id)}
        />
      ))}
    </ListGroup>
  );
}
