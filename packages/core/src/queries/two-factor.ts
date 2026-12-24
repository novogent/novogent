import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { errorKey } from "./error-key.ts";
import {
  AUTH_KEY,
  type AuthCalls,
  AuthRefusal,
  refusalKey,
  useAuthHasPassword,
  useRefreshAuth,
} from "./security.ts";

/** How many digits an authenticator app shows. */
export const CODE_LENGTH = 6;

/** The code a person gave after their password. */
export interface GivenCode {
  /** One of the codes saved for a lost phone, in place of the app's. */
  backup: boolean;
  code: string;
  /** This device is not asked again for 30 days. */
  trust: boolean;
}

/** The refusals that end the sign-in: the person starts again with their password. */
const ENDED = new Set(["INVALID_TWO_FACTOR_COOKIE", "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"]);

/** A backup code as the server keeps it: two groups of five, whose letter case counts. */
const backupCode = (typed: string) =>
  typed.replace(/[\s-]/g, "").replace(/^(.{5})(.{5})$/, "$1-$2");

/**
 * Asks for the authenticator app's code, or a backup code. The app's code goes off with its last
 * digit. `verify` throws `AuthRefusal`; `onEnded` gets the reason when only a new sign-in helps.
 */
export function useCodeStep({
  verify,
  onDone,
  onEnded,
}: {
  verify: (given: GivenCode) => Promise<unknown>;
  onDone: () => Promise<void> | void;
  onEnded?: (problem: ReturnType<typeof errorKey>) => void;
}) {
  const [backup, setBackup] = useState(false);
  const [typed, setTyped] = useState("");
  const [trust, setTrust] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReturnType<typeof errorKey> | null>(null);
  const isReady = (text: string) => text.length === (backup ? 11 : CODE_LENGTH);

  const send = async (code: string) => {
    if (busy || !isReady(code)) return;
    setBusy(true);
    setProblem(null);
    try {
      await verify({ backup, code, trust });
    } catch (error) {
      const said = refusalKey(error) ?? "errors.unknown";
      setBusy(false);
      if (error instanceof AuthRefusal && ENDED.has(error.code ?? "") && onEnded) onEnded(said);
      else {
        setProblem(said);
        // An emptied field takes the next code whole.
        if (!backup) setTyped("");
      }
      return;
    }
    await onDone();
    setBusy(false);
  };

  return {
    backup,
    typed,
    trust,
    setTrust,
    busy,
    problem,
    ready: isReady(backup ? backupCode(typed) : typed),
    type: (text: string) => {
      if (busy) return;
      const next = backup ? text : text.replace(/\D/g, "").slice(0, CODE_LENGTH);
      setTyped(next);
      if (next) setProblem(null);
      if (!backup && next.length === CODE_LENGTH && next !== typed) void send(next);
    },
    submit: () => void send(backup ? backupCode(typed) : typed),
    swap: () => {
      setBackup(!backup);
      setTyped("");
      setProblem(null);
    },
  };
}

/** Under which name an app lists the account: each workspace is one of its own there. */
export const authenticatorIssuer = (workspace: string) =>
  `Novogent ${workspace.replaceAll(":", " ")}`;

/** The key in a setup's address in groups of four, for typing it where no camera reads the code. */
export const setupKeyOf = (uri: string): string =>
  (/[?&]secret=([A-Z2-7]+)/.exec(uri)?.[1] ?? "").replace(/(.{4})(?=.)/g, "$1 ");

type Task = "on" | "off" | "codes";

/**
 * Turning the authenticator app on, off, and making new backup codes, each behind the password. The
 * backup codes come before the app's first code, so nobody is asked for codes without having them.
 * `onDone` runs after each, before the lists are read again; turning the app on or off made the server
 * replace this device's sign-in.
 */
export function useAuthenticator(
  calls: AuthCalls,
  { issuer, onDone }: { issuer: string; onDone?: (task: Task) => Promise<void> | void },
) {
  const refresh = useRefreshAuth();
  const hasPassword = useAuthHasPassword(calls);
  const on = useQuery({
    queryKey: [...AUTH_KEY, "authenticator"],
    queryFn: calls.authenticator,
    retry: false,
    meta: { ownErrorState: true },
  });
  const [task, setTask] = useState<Task | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReturnType<typeof errorKey> | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [done, setDone] = useState<Task | null>(null);

  const close = () => {
    setTask(null);
    setPassword("");
    setProblem(null);
    setUri(null);
    setBackupCodes(null);
    setSaved(false);
  };
  const settle = async (finished: Task) => {
    close();
    setDone(finished);
    await onDone?.(finished);
    await refresh();
  };
  const submit = async () => {
    if (busy || !password || !task) return;
    setBusy(true);
    setProblem(null);
    try {
      if (task === "on") {
        const setup = await calls.startAuthenticator({ password, issuer });
        setUri(setup.uri);
        setBackupCodes(setup.backupCodes);
      } else if (task === "codes") setBackupCodes(await calls.newBackupCodes(password));
      else {
        await calls.stopAuthenticator(password);
        await settle("off");
      }
      setPassword("");
    } catch (error) {
      setProblem(refusalKey(error));
    } finally {
      setBusy(false);
    }
  };

  return {
    pending: on.isPending || hasPassword.isPending,
    failed: on.isError || hasPassword.isError,
    retry: () => void refresh(),
    on: on.data === true,
    /** Codes follow a password, so an account without one has nothing to turn on. */
    hasPassword: hasPassword.data === true,
    task,
    step: backupCodes === null ? "password" : saved ? "app" : "codes",
    start: (next: Task) => {
      close();
      setDone(null);
      setTask(next);
    },
    close,
    password,
    setPassword,
    busy,
    problem,
    submit: () => void submit(),
    /** What the authenticator app scans or opens; null until the password was right. */
    uri,
    backupCodes: backupCodes ?? [],
    /** The person has the backup codes: on to the app, or done where only the codes were new. */
    codesSaved: () => (task === "codes" ? void settle("codes") : setSaved(true)),
    /** The app's first code, which turns it on. */
    verify: ({ code }: GivenCode) => calls.finishAuthenticator(code),
    verified: () => settle("on"),
    done,
  } as const;
}
