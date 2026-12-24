import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { deviceKind } from "../security/devices.ts";
import { pairingLink } from "../security/pairing-link.ts";
import { errorKey } from "./error-key.ts";

/** A refusal from the auth server, carrying its field-free code. */
export class AuthRefusal extends Error {
  readonly code: string | undefined;
  constructor(code: string | undefined) {
    super(code ?? "UNKNOWN");
    this.code = code;
  }
}

/** The person's words for a refused auth call; null while nothing failed. */
export const refusalKey = (error: unknown) =>
  error ? errorKey(error instanceof AuthRefusal ? error.code : undefined) : null;

export interface SignedInDevice {
  token: string;
  userAgent?: string | null;
  updatedAt: Date | string;
}

export interface PasskeyRow {
  id: string;
  name?: string | null;
  createdAt?: Date | string | null;
}

/** A one-time code that signs a phone in; `code` is null where no phone can come. */
export interface PairingCode {
  addresses: string[];
  code: string | null;
  expiresAt: Date | null;
}

/** The `otpauth:` address an authenticator app reads, and the codes for when the app is lost. */
export interface AuthenticatorSetup {
  uri: string;
  backupCodes: string[];
}

/**
 * The auth server's calls about the person's own sign-in, which each app makes with its own client.
 * A refusal throws `AuthRefusal`.
 */
export interface AuthCalls {
  devices: () => Promise<SignedInDevice[]>;
  passkeys: () => Promise<PasskeyRow[]>;
  accounts: () => Promise<{ providerId: string }[]>;
  signOutDevice: (token: string) => Promise<unknown>;
  signOutOthers: () => Promise<unknown>;
  removePasskey: (id: string) => Promise<unknown>;
  changePassword: (given: { current: string; next: string }) => Promise<unknown>;
  /** Sets the fallback password of an account that has none. */
  setPassword: (next: string) => Promise<unknown>;
  pairingCode: () => Promise<PairingCode>;
  /** Whether a password sign-in also asks for an authenticator app's code. */
  authenticator: () => Promise<boolean>;
  /** Prepares an app under `issuer`. Nothing asks for its codes before `finishAuthenticator`. */
  startAuthenticator: (given: { password: string; issuer: string }) => Promise<AuthenticatorSetup>;
  /** Turns it on with the app's first code. The server replaces this device's sign-in. */
  finishAuthenticator: (code: string) => Promise<unknown>;
  /** Turns it off. The server replaces this device's sign-in. */
  stopAuthenticator: (password: string) => Promise<unknown>;
  /** New backup codes in place of the old ones. */
  newBackupCodes: (password: string) => Promise<string[]>;
}

/** Every auth query sits under this key, so a new sign-in refreshes them together. */
export const AUTH_KEY = ["auth"] as const;

const options = { retry: false, meta: { ownErrorState: true } } as const;

/** The signed-in devices, looked at again every `refetchInterval` ms. Only a recent sign-in may. */
export function useAuthDevices(calls: AuthCalls, refetchInterval?: number) {
  return useQuery({
    queryKey: [...AUTH_KEY, "devices"],
    queryFn: calls.devices,
    refetchInterval,
    ...options,
  });
}

/** Whether the server lists the devices only after the person signs in again. */
export const needsNewSignIn = (error: unknown): boolean =>
  error instanceof AuthRefusal && error.code === "SESSION_NOT_FRESH";

function useAuthPasskeys(calls: AuthCalls) {
  return useQuery({ queryKey: [...AUTH_KEY, "passkeys"], queryFn: calls.passkeys, ...options });
}

/** Whether the account has a password, the fallback to its passkeys. */
export function useAuthHasPassword(calls: AuthCalls) {
  return useQuery({
    queryKey: [...AUTH_KEY, "accounts"],
    queryFn: async () =>
      (await calls.accounts()).some((account) => account.providerId === "credential"),
    ...options,
  });
}

/** Reads the person's ways in and devices again, after one of them changed. */
export function useRefreshAuth() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.invalidateQueries({ queryKey: AUTH_KEY }), [queryClient]);
}

/** The account's passkeys, and removing one while another way in remains. */
export function usePasskeyList(calls: AuthCalls) {
  const refresh = useRefreshAuth();
  const passkeys = useAuthPasskeys(calls);
  const hasPassword = useAuthHasPassword(calls);
  const remove = useMutation({ mutationFn: calls.removePasskey, onSuccess: refresh });
  const keys = passkeys.data ?? [];
  // The last way in stays: the server refuses it too (LAST_WAY_IN).
  return { passkeys, keys, remove, lastWayIn: hasPassword.data === false && keys.length <= 1 };
}

const PHONES = new Set(["iOS", "iPadOS", "Android"]);

/** What a signed-in device is called, and whether it is a phone. */
export function useDeviceLabel() {
  const { t } = useTranslation();
  return useCallback(
    (userAgent: string | null | undefined): { label: string; phone: boolean } => {
      const kind = deviceKind(userAgent);
      const app =
        kind.app === "desktop"
          ? t("security.devices.desktop")
          : kind.app === "phone"
            ? t("security.devices.phoneApp")
            : kind.browser;
      return {
        label: [app, kind.system].filter(Boolean).join(" · ") || t("security.devices.unknown"),
        phone: Boolean(kind.system && PHONES.has(kind.system)),
      };
    },
    [t],
  );
}

/** The devices with this one first, then the last used, and the ways to sign them out. */
export function useDeviceList(
  calls: AuthCalls,
  devices: readonly SignedInDevice[],
  current: string | null,
) {
  const refresh = useRefreshAuth();
  const signOut = useMutation({ mutationFn: calls.signOutDevice, onSuccess: refresh });
  const signOutOthers = useMutation({
    mutationFn: () => calls.signOutOthers(),
    onSuccess: refresh,
  });
  const sorted = [...devices].sort(
    (a, b) =>
      Number(b.token === current) - Number(a.token === current) ||
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  return {
    sorted,
    signOut,
    signOutOthers,
    failure: refusalKey(signOut.error ?? signOutOthers.error),
  };
}

export const PASSWORD_MIN = 8;

/**
 * The form that changes the account's password, or sets one where it has none. A changed password
 * signs every other device out. `onSaved` runs before the lists are read again.
 */
export function usePasswordForm(
  calls: AuthCalls,
  onSaved?: (kind: "set" | "changed") => Promise<void> | void,
) {
  const { t } = useTranslation();
  const refresh = useRefreshAuth();
  const hasPassword = useAuthHasPassword(calls);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saved, setSaved] = useState<"set" | "changed" | null>(null);
  const has = hasPassword.data === true;

  const close = () => {
    setOpen(false);
    setCurrent("");
    setNext("");
  };
  const save = useMutation({
    mutationFn: () => (has ? calls.changePassword({ current, next }) : calls.setPassword(next)),
    onSuccess: async () => {
      const kind = has ? "changed" : "set";
      close();
      setSaved(kind);
      await onSaved?.(kind);
      await refresh();
    },
  });
  const refusal =
    save.error instanceof AuthRefusal
      ? t(errorKey(save.error.code))
      : save.error
        ? t("errors.unknown")
        : null;
  const wrongCurrent = save.error instanceof AuthRefusal && save.error.code === "INVALID_PASSWORD";
  const ready = next.length >= PASSWORD_MIN && (!has || current !== "");
  return {
    pending: hasPassword.isPending,
    has,
    open,
    show: () => {
      setSaved(null);
      save.reset();
      setOpen(true);
    },
    close,
    current,
    setCurrent,
    next,
    setNext,
    saved,
    saving: save.isPending,
    ready,
    submit: () => {
      if (ready) save.mutate();
    },
    currentProblem: wrongCurrent ? refusal : null,
    nextProblem:
      next.length > 0 && next.length < PASSWORD_MIN
        ? t("auth.shortPassword")
        : wrongCurrent
          ? null
          : refusal,
  };
}

/** How often the page looks whether the phone arrived. */
const LOOK_MS = 3_000;

/** A code that signs another phone in: made on request, watched until the phone came or it expired. */
export function usePairPhone(calls: AuthCalls, devices: readonly { token: string }[]) {
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set());
  const [expired, setExpired] = useState(false);
  const make = useMutation({
    mutationFn: () => calls.pairingCode(),
    onMutate: () => {
      setKnown(new Set(devices.map((device) => device.token)));
      setExpired(false);
    },
  });
  const { code = null, addresses = [], expiresAt = null } = make.data ?? {};
  const done = code !== null && devices.some((device) => !known.has(device.token));
  const waiting = code !== null && !done && !expired;
  useAuthDevices(calls, waiting ? LOOK_MS : undefined);

  useEffect(() => {
    if (!waiting || !expiresAt) return;
    const timer = setTimeout(() => setExpired(true), expiresAt.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [waiting, expiresAt]);

  return {
    make: () => make.mutate(),
    making: make.isPending,
    done,
    expired,
    /** What the code on the screen says; null while there is none to scan. */
    link: code !== null && !done ? pairingLink({ addresses, code }) : null,
    problem: make.isError ? "failed" : make.data && code === null ? "unreachable" : null,
  } as const;
}
