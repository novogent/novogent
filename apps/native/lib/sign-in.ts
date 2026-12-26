import { PHONE_CLIENT_ID } from "@novogent/api/schemas/access";
import { APP_ORIGIN } from "@novogent/api/schemas/live-socket";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { cookieAfter, cookieHeader } from "@novogent/core/cookies";
import type { Pairing } from "@novogent/core/pairing-link";
import { AuthRefusal, errorCodeOf, forgetUnsaved, type GivenCode } from "@novogent/core/queries";
import { fetch } from "expo/fetch";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { z } from "zod";

import { workspaceBehind } from "@/lib/address";
import {
  forgetSession,
  keepServer,
  keepSession,
  openWorkspace,
  type Person,
  personSchema,
  sessionOf,
  startSession,
  type Workspace,
} from "@/lib/workspaces";

const GRANT = "urn:ietf:params:oauth:grant-type:device_code";
/** What the server adds to the wait when it is asked too often (RFC 8628). */
const SLOW_DOWN_MS = 5_000;
const TIMEOUT_MS = 15_000;

const SYSTEM = Platform.OS === "ios" ? (Platform.isPad ? "iPad" : "iPhone") : "Android";

const answerSchema = z.record(z.string(), z.unknown()).nullable();

interface Answer {
  ok: boolean;
  status: number;
  body: z.infer<typeof answerSchema>;
  /** What came as it came, for an answer that is a list. */
  raw: unknown;
  cookie: string;
}

/** Asks the sign-in endpoints; throws when nothing answers. `cookie` is what to send from now on. */
export async function ask(
  origin: string,
  path: string,
  cookie = "",
  body?: object,
): Promise<Answer> {
  const response = await fetch(`${origin}/api/auth${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      // The app has no web origin; the server trusts its scheme instead.
      "expo-origin": APP_ORIGIN,
      // The person knows this phone by it in the list of devices.
      "user-agent": `Novogent/${NOVOGENT_VERSION} (${SYSTEM})`,
      ...(cookie ? { cookie: cookieHeader(cookie) } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
    credentials: "omit",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  const raw: unknown = text ? JSON.parse(text) : {};
  const parsed = answerSchema.safeParse(raw);
  return {
    ok: response.ok,
    status: response.status,
    body: parsed.success ? parsed.data : {},
    raw,
    cookie: cookieAfter(cookie, response.headers.get("set-cookie")),
  };
}

const signedInSchema = z.object({ user: personSchema, session: z.object({ id: z.string() }) });
const addressesSchema = z.object({ addresses: z.array(z.string()), end: z.string() });

/**
 * Who is signed in to the workspace: a person, nobody, or unknown while its server does not answer.
 * A sign-in that was closed elsewhere is forgotten here.
 */
export async function readPerson({ id, origin }: Workspace): Promise<Person | null | "unknown"> {
  const cookie = await sessionOf(id);
  if (!cookie) return null;
  try {
    const answer = await ask(origin, "/get-session", cookie);
    if (!answer.ok) return "unknown";
    const found = signedInSchema.safeParse(answer.body);
    if (!found.success) {
      await forgetSession(id);
      return null;
    }
    if (answer.cookie !== cookie) await keepSession(id, answer.cookie);
    keepServer(id, { session: found.data.session.id });
    return found.data.user;
  } catch {
    return "unknown";
  }
}

/** Learns every address the server answers at now, which its owner may have changed, and the end key. */
export async function readAddresses({ id, origin }: Workspace): Promise<void> {
  const cookie = await sessionOf(id);
  if (!cookie) return;
  const answer = await ask(origin, "/phone/addresses", cookie).catch(() => null);
  const told = addressesSchema.safeParse(answer?.ok ? answer.body : null);
  if (told.success) keepServer(id, told.data);
}

/** The refusal an answer carries, with its code. */
export const refusalOf = ({ status, body }: Answer) =>
  new AuthRefusal(errorCodeOf({ ...body, status }));

/** A right password whose account also asks for its authenticator app's code. */
export interface HalfSignIn {
  /** The cookies by which the server knows it again, kept nowhere but here. */
  half: string;
}

export const isHalf = (outcome: string | HalfSignIn | null): outcome is HalfSignIn =>
  typeof outcome === "object" && outcome !== null;

export type SignInProblem =
  | "wrongPassword"
  | "accountClosed"
  | "tooMany"
  | "denied"
  | "expired"
  | "failed";
/** Null for a sign-in that worked. */
type Outcome = Promise<SignInProblem | null>;

export async function signInWithPassword(
  { id, origin }: Workspace,
  given: { email: string; password: string },
): Promise<SignInProblem | HalfSignIn | null> {
  try {
    const { ok, status, body, cookie } = await ask(origin, "/sign-in/email", "", given);
    if (status === 429) return "tooMany";
    if (body?.code === "ACCOUNT_CLOSED") return "accountClosed";
    if (!ok) return body?.code === "INVALID_EMAIL_OR_PASSWORD" ? "wrongPassword" : "failed";
    if (body?.twoFactorRedirect === true) return { half: cookie };
    await startSession(id, cookie);
    return null;
  } catch {
    return "failed";
  }
}

/** Finishes a half sign-in with the app's code or a backup code; a refusal throws. */
export async function finishSignIn(
  { id, origin }: Workspace,
  { half }: HalfSignIn,
  { backup, code }: GivenCode,
): Promise<void> {
  const answer = await ask(
    origin,
    backup ? "/two-factor/verify-backup-code" : "/two-factor/verify-totp",
    half,
    { code },
  );
  if (!answer.ok) throw refusalOf(answer);
  await startSession(id, answer.cookie);
}

const codeSchema = z.object({
  device_code: z.string(),
  user_code: z.string(),
  interval: z.number(),
  expires_in: z.number(),
});

/**
 * Signs in through the phone's browser, where the person's passkeys are: it opens the approval page
 * and waits for the answer. `onCode` gets the code the page shows, to compare. `left` ends the wait.
 * `invitation` is the token of the link the person was invited with.
 */
export async function signInWithBrowser(
  { id, origin }: Workspace,
  onCode: (code: string) => void,
  left: AbortSignal,
  invitation?: string,
): Outcome {
  try {
    const asked = await ask(origin, "/device/code", "", { client_id: PHONE_CLIENT_ID });
    const code = codeSchema.safeParse(asked.body);
    if (!asked.ok || !code.success) return "failed";
    const { device_code, user_code, interval, expires_in } = code.data;
    onCode(user_code);
    const approval = `/device?user_code=${encodeURIComponent(user_code)}`;
    // An invited person makes their account first and comes to the approval from there.
    const page = invitation
      ? `${origin}/login?${new URLSearchParams({ invite: invitation, redirect: approval })}`
      : origin + approval;
    // The code stays on screen, so the person can still approve it from another device.
    void WebBrowser.openBrowserAsync(page).catch(() => undefined);
    let wait = interval * 1000;
    const deadline = Date.now() + expires_in * 1000;
    while (!left.aborted) {
      await new Promise((wake) => setTimeout(wake, wait));
      if (left.aborted) break;
      if (Date.now() > deadline) return "expired";
      const answer = await ask(origin, "/device/token", "", {
        grant_type: GRANT,
        device_code,
        client_id: PHONE_CLIENT_ID,
        // A dropped connection waits for the next turn.
      }).catch(() => null);
      if (answer?.ok) {
        await startSession(id, answer.cookie);
        // Android's browser is another app and stays; only iOS has a sheet to close.
        if (Platform.OS === "ios") WebBrowser.dismissBrowser();
        return null;
      }
      const refused = answer?.body?.error;
      if (refused === "slow_down") wait += SLOW_DOWN_MS;
      if (refused === "access_denied") return "denied";
      if (refused === "expired_token") return "expired";
    }
    return null;
  } catch {
    return "failed";
  }
}

export type PairingProblem = "unreachable" | "used" | "other" | "failed";

/** Signs in with a pairing code at `origin`, the one of its addresses the person was shown. */
export async function pair(
  { addresses, code }: Pairing,
  origin: string,
): Promise<PairingProblem | null> {
  try {
    const { ok, body, cookie } = await ask(origin, "/phone/pair", "", { code });
    if (!ok) return body?.code === "PAIRING_CODE_INVALID" ? "used" : "failed";
    const known = await workspaceBehind(origin);
    const person = known?.person;
    if (person) {
      // Anybody in the workspace can send a code of their own, which would put them in this place.
      const found = signedInSchema.safeParse((await ask(origin, "/get-session", cookie)).body);
      if (!found.success || found.data.user.id !== person.id) {
        await ask(origin, "/sign-out", cookie, {}).catch(() => undefined);
        return found.success ? "other" : "failed";
      }
    }
    // Opened only now: a code that does not work leaves the phone as it was.
    const workspace = openWorkspace(origin, addresses, known);
    await startSession(workspace.id, cookie);
    return null;
  } catch {
    return "failed";
  }
}

/** Ends the sign-in on the server, and on this phone even when the server does not answer. */
export async function signOut({ id, origin }: Workspace): Promise<void> {
  const cookie = await sessionOf(id);
  if (cookie) await ask(origin, "/sign-out", cookie, {}).catch(() => undefined);
  forgetUnsaved();
  await forgetSession(id);
}
