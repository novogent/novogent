import { hostOf, parseServerAddress } from "@novogent/core/server-address";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { ScanQrCode } from "lucide-react-native";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { Scanner } from "@/components/scanner";
import { SignIn } from "@/components/sign-in";
import { StartPage } from "@/components/start-page";
import { doorOf, workspaceBehind } from "@/lib/address";
import { invitationIn, invitationOf, keepInvitation } from "@/lib/invitation";
import { findServer, type Read, readFit } from "@/lib/server";
import { SessionProvider } from "@/lib/session";
import { readAddresses, readPerson, signOut } from "@/lib/sign-in";
import {
  chooseWorkspace,
  closeWorkspace,
  keepPerson,
  openWorkspace,
  removeWorkspace,
  sessionOf,
  useWorkspaces,
  type Workspace,
} from "@/lib/workspaces";

/**
 * The app for whoever is signed in, and until then the way there: which Novogent this phone opens,
 * and who the person is.
 */
export function Gate({ children }: { children: ReactNode }) {
  const { open, visit } = useWorkspaces();
  if (open)
    return (
      <Opened key={`${open.id}:${visit}`} workspace={open}>
        {children}
      </Opened>
    );
  return <Choose />;
}

/** The workspaces this phone knows, and the address of another. */
function Choose() {
  const { t } = useTranslation();
  const { all, before } = useWorkspaces();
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
      const known = await workspaceBehind(found.origin);
      const workspace = openWorkspace(found.origin, undefined, known);
      keepInvitation(workspace.id, invitationIn(text));
      return;
    }
    setBusy(false);
    setProblem(t(`desktop.setup.${found.problem}`, { host: hostOf(parsed.candidates[0] ?? text) }));
  };

  return (
    <StartPage
      title={t("desktop.setup.title")}
      intro={t("desktop.setup.intro")}
      onBack={before ? () => chooseWorkspace(before.id) : undefined}
      lead={all.length > 0 ? <Known all={all} /> : null}
    >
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
    </StartPage>
  );
}

/**
 * Whether the app and the workspace fit, and who is signed in. A person this phone knows sees the
 * app at once, also without a network, while the server is asked behind it; it is asked again when
 * they come back to the app and when a call says the sign-in is over.
 */
function Opened({ workspace, children }: { workspace: Workspace; children: ReactNode }) {
  const { t } = useTranslation();
  const { id, person } = workspace;
  /** What the phone signs its calls with; null once it is known to have nothing. */
  const [cookie, setCookie] = useState<string | null>();
  const [read, setRead] = useState<Read>();
  const asking = useRef(false);
  const latest = useRef(workspace);
  useEffect(() => {
    latest.current = workspace;
  });

  const check = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const kept = await sessionOf(id);
      setCookie((before) => before ?? kept);
      // A sign-in from another network's address goes nowhere before the address proved itself.
      const origin = await doorOf(latest.current).settle();
      const found: Read = origin ? await readFit(origin) : { fit: "unreachable", way: "install" };
      if (found.fit === "fits") {
        const here = { ...latest.current, origin: origin ?? latest.current.origin };
        const who = await readPerson(here);
        if (who !== "unknown") {
          keepPerson(id, who);
          if (who) void readAddresses(here);
          else setCookie(null);
        }
      }
      setRead(found);
    } finally {
      asking.current = false;
    }
  }, [id]);
  const again = useCallback(() => void check(), [check]);

  useEffect(() => {
    again();
    const seen = AppState.addEventListener("change", (state) => {
      if (state === "active") again();
    });
    return () => seen.remove();
  }, [again]);

  const leave = useCallback(async () => {
    await signOut(latest.current);
    setCookie(null);
    keepPerson(id, null);
  }, [id]);

  const misfit = read?.fit === "serverTooOld" || read?.fit === "appTooOld";
  if (cookie && person && !misfit)
    return (
      <SessionProvider
        workspace={workspace}
        person={person}
        cookie={cookie}
        onLost={again}
        onSignOut={leave}
      >
        {children}
      </SessionProvider>
    );
  if (!read) return <StartPage intro={t("desktop.setup.connecting")} onBack={closeWorkspace} />;
  const retry = () => {
    setRead(undefined);
    again();
  };
  if (read.fit !== "fits")
    return <Unfit read={read} host={hostOf(workspace.origin)} onRetry={retry} />;
  return (
    <SignIn
      workspace={workspace}
      invitation={invitationOf(id)}
      onSignedIn={() => {
        keepInvitation(id, undefined);
        setCookie(undefined);
        retry();
      }}
      onBack={closeWorkspace}
      foot={
        <Button
          testID="remove"
          size="lg"
          variant="quietDanger"
          onPress={() => void removeWorkspace(id)}
        >
          {t("phone.start.remove")}
        </Button>
      }
    />
  );
}

/** Why the workspace does not open here, and what changes that. */
function Unfit({ read, host, onRetry }: { read: Read; host: string; onRetry: () => void }) {
  const { t } = useTranslation();
  const { fit, way } = read;
  if (fit === "fits") return null;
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
    <StartPage
      title={said.title}
      titleId={fit}
      intro={said.body}
      introId={fit === "appTooOld" ? way : undefined}
      onBack={closeWorkspace}
    >
      <Button testID="retry" variant="primary" size="lg" onPress={onRetry}>
        {t("desktop.setup.retry")}
      </Button>
      <Button testID="another" size="lg" onPress={closeWorkspace}>
        {t("desktop.setup.another")}
      </Button>
    </StartPage>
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
