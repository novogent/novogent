import type { AppRouterClient } from "@novogent/api/routers/index";
import { PushUnreachable, signUpDevice } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { pickLanguage, useTranslation } from "@novogent/i18n";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { useSession } from "@/lib/session";
import { Push, type PushWords } from "@/modules/push";

import { carrier } from "./push-carrier";
import { keepPush, keptPush, nextPushTurn, pushTurn, silencePush, useKeptPush } from "./push-store";

// Notifications on this phone (ADR-018), as encrypted pushes from the company's own server: through
// Play services on Android, through the relay and Apple on an iPhone or iPad. An iPhone that has not
// reached the relay shows its own notes while the app is open.

/** Android without Google Play services has nothing to carry a push. */
const supported = Platform.OS === "ios" || Boolean(Push?.available());

/** `open` is a system that would still ask the person. */
type Permission = "granted" | "denied" | "open";

let permission: Permission | undefined;
const listeners = new Set<() => void>();

const permissionOf = (told: Notifications.NotificationPermissionsStatus): Permission =>
  told.granted || told.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
    ? "granted"
    : told.canAskAgain
      ? "open"
      : "denied";

async function readPermission(told = Notifications.getPermissionsAsync()): Promise<Permission> {
  const next = permissionOf(await told);
  if (next !== permission) {
    permission = next;
    for (const listener of listeners) listener();
  }
  return next;
}

/** The system's permission, followed as the person changes it in the phone's settings. */
function usePermission(): Permission | undefined {
  useEffect(() => {
    void readPermission();
    const seen = AppState.addEventListener("change", (state) => {
      if (state === "active") void readPermission();
    });
    return () => seen.remove();
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => permission,
  );
}

/** What Android shows and says of the app's notifications while no code of ours runs. */
function usePushWords(): PushWords {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      general: t("phone.push.general"),
      sending: t("phone.push.sending"),
      failed: t("phone.push.failed"),
      requests: t("phone.push.channel.requests"),
      messages: t("phone.push.channel.messages"),
      calls: t("phone.push.channel.calls"),
      routines: t("phone.push.channel.routines"),
      company: t("phone.push.channel.company"),
    }),
    [t],
  );
}

interface Here {
  client: AppRouterClient;
  workspace: string;
  language: string;
  words: PushWords;
}

/** Signs the phone up with its carrier and the server; `enable` is the person's own press. */
async function signUp({ client, workspace, language, words }: Here, enable: boolean) {
  const through = carrier;
  if (!through) return;
  const attempt = enable ? nextPushTurn() : pushTurn();
  const wanted = () => attempt === pushTurn();
  try {
    const device = await signUpDevice(client, {
      device: keptPush(workspace).device,
      enable,
      language: pickLanguage([language]),
      label:
        `Novogent · ${Constants.deviceName ?? (Platform.OS === "ios" ? "iPhone" : "Android")}`.slice(
          0,
          80,
        ),
      subscribe: (publicKey) => through.register(workspace, publicKey),
      wanted,
      turnedOff: () => keptPush(workspace).choice === "off",
    });
    if (device) {
      through.keep(workspace, { ...words, device });
      keepPush(workspace, { choice: "on", device });
    } else {
      // Removed on the server, or another person's: it is turned on again only by a press.
      keepPush(workspace, { choice: "off" });
      await silencePush(workspace);
    }
  } catch (error) {
    // An address that came after the person turned them off or signed out.
    if (keptPush(workspace).choice !== "on") through.forget(workspace);
    throw error;
  }
}

function useHere(): Here {
  const { client, workspace } = useSession();
  const { i18n } = useTranslation();
  const words = usePushWords();
  const { language } = i18n;
  return useMemo(
    () => ({ client, workspace: workspace.id, language, words }),
    [client, workspace.id, language, words],
  );
}

export interface PhonePush {
  state: "unsupported" | "off" | "on" | "refused" | "loading";
  turnOn(): Promise<void>;
  turnOff(): Promise<void>;
}

/** Notifications of the open workspace on this phone, and what turns them on and off. */
export function usePhonePush(): PhonePush {
  const here = useHere();
  const { tell } = useApi();
  const { t } = useTranslation();
  const allowed = usePermission();
  const { choice } = useKeptPush(here.workspace);
  const [busy, setBusy] = useState(false);

  const turnOn = useCallback(async () => {
    if (!supported) return;
    setBusy(true);
    try {
      // Android asks only once the app has a channel to show notes in.
      Push?.nameChannels(here.words);
      const given = await readPermission(Notifications.requestPermissionsAsync());
      if (given !== "granted") {
        // Refused or dismissed: remembered as off, so the app does not offer again.
        keepPush(here.workspace, { choice: "off" });
        if (given === "denied") tell({ text: t("phone.push.blocked"), tone: "error" });
        return;
      }
      // An iPhone writes its own notes while the app is open until its sign-up succeeds.
      if (Platform.OS === "ios") keepPush(here.workspace, { choice: "on" });
      await signUp(here, true);
    } catch (error) {
      if (Platform.OS === "ios") return;
      const text = t(
        error instanceof PushUnreachable
          ? "notifications.settings.unreachable"
          : "phone.push.noPush",
      );
      tell({ text, tone: "error" });
    } finally {
      setBusy(false);
    }
  }, [here, t, tell]);

  const turnOff = useCallback(async () => {
    const { device } = keptPush(here.workspace);
    keepPush(here.workspace, { choice: "off" });
    await silencePush(here.workspace);
    if (device) await here.client.notifications.remove({ device }).catch(() => undefined);
  }, [here]);

  const state = !supported
    ? "unsupported"
    : busy || !allowed
      ? "loading"
      : allowed === "denied"
        ? "refused"
        : choice === "on" && allowed === "granted"
          ? "on"
          : "off";
  return { state, turnOn, turnOff };
}

/** Whether to offer them: the person never chose in this workspace, and the system does not refuse. */
export const offersPush = (workspace: string): boolean =>
  supported &&
  keptPush(workspace).choice === undefined &&
  permission !== undefined &&
  permission !== "denied";

/**
 * Keeps the server's record of the phone current: its carrier may have given it another address, the
 * server's data may be new, or the person speaks another language now.
 */
export function usePushSync(): void {
  const here = useHere();
  const on = usePermission() === "granted";
  useEffect(() => {
    const { choice, device } = keptPush(here.workspace);
    if (!on || !carrier || choice !== "on") return;
    // Turned on here and never signed up, as on an iPhone whose relay was away, is a first sign-up.
    // The server or the carrier are away: the next opening tries again.
    void signUp(here, !device).catch(() => undefined);
  }, [here, on]);
}
