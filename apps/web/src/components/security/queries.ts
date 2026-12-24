import {
  type AuthCalls,
  AuthRefusal,
  errorCodeOf,
  type GivenCode,
  useAuthDevices,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import z from "zod";

import { noteLanguageOf, syncDevice } from "@/components/notifications/device";
import { authClient } from "@/lib/auth-client";

/** The auth client answers `{ data, error }`; queries and mutations want a value or a throw. */
export async function unwrap<T>(
  answer: Promise<{ data: T | null; error: object | null }>,
): Promise<T> {
  const { data, error } = await answer;
  if (error || data === null) throw new AuthRefusal(error ? errorCodeOf(error) : undefined);
  return data;
}

const pairingSchema = z.object({
  data: z
    .object({
      addresses: z.array(z.string()),
      code: z.string().nullable(),
      expiresAt: z.coerce.date().nullable(),
    })
    .nullable(),
  error: z.object({ code: z.string().optional() }).nullable(),
});

const answerSchema = z.object({
  data: z.object({ status: z.boolean() }).nullable(),
  error: z.object({ code: z.string().optional() }).nullable(),
});

const authenticatorSchema = z.object({ totpURI: z.string(), backupCodes: z.array(z.string()) });

/** Finishes a password sign-in with the code of the authenticator app, or a backup code. */
export const verifySignInCode = ({ backup, code, trust }: GivenCode): Promise<unknown> => {
  const given = { code, trustDevice: trust };
  return backup
    ? unwrap(authClient.twoFactor.verifyBackupCode(given))
    : unwrap(authClient.twoFactor.verifyTotp(given));
};

/** The person's own sign-in on the server, through the browser's auth client. */
export const authCalls: AuthCalls = {
  devices: () => unwrap(authClient.listSessions()),
  passkeys: () => unwrap(authClient.passkey.listUserPasskeys()),
  accounts: () => unwrap(authClient.listAccounts()),
  signOutDevice: (token) => unwrap(authClient.revokeSession({ token })),
  signOutOthers: () => unwrap(authClient.revokeOtherSessions()),
  removePasskey: (id) => unwrap(authClient.passkey.deletePasskey({ id })),
  // Whoever knew the old password may still be signed in somewhere.
  changePassword: ({ current, next }) =>
    unwrap(
      authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: true,
      }),
    ),
  // packages/auth/src/password.ts
  setPassword: (newPassword) =>
    unwrap(
      authClient
        .$fetch("/password/set", { method: "POST", body: { newPassword }, throw: false })
        .then((answer) => answerSchema.parse(answer)),
    ),
  // packages/auth/src/phone.ts
  pairingCode: () =>
    unwrap(
      authClient
        .$fetch("/phone/pairing-code", { method: "POST", body: {}, throw: false })
        .then((answer) => pairingSchema.parse(answer)),
    ),
  authenticator: async () => (await unwrap(authClient.getSession())).user.twoFactorEnabled === true,
  startAuthenticator: async (given) => {
    const setup = authenticatorSchema.parse(await unwrap(authClient.twoFactor.enable(given)));
    return { uri: setup.totpURI, backupCodes: setup.backupCodes };
  },
  finishAuthenticator: (code) => unwrap(authClient.twoFactor.verifyTotp({ code })),
  stopAuthenticator: (password) => unwrap(authClient.twoFactor.disable({ password })),
  newBackupCodes: async (password) =>
    (await unwrap(authClient.twoFactor.generateBackupCodes({ password }))).backupCodes,
};

/** What follows a sign-in the server replaced: this browser's notifications belonged to the old one. */
export function useNewSignIn(): () => Promise<void> {
  const { t, i18n } = useTranslation();
  return () => syncDevice(noteLanguageOf(i18n.language), t("notifications.settings.unknownDevice"));
}

export const useDevices = (refetchInterval?: number) => useAuthDevices(authCalls, refetchInterval);
