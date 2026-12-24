import { sessionTokenOf } from "@novogent/core/cookies";
import { type AuthCalls, useAuthDevices } from "@novogent/core/queries";
import { useMemo } from "react";
import { z } from "zod";

import { doorOf } from "@/lib/address";
import { useSession } from "@/lib/session";
import { ask, readPerson, refusalOf } from "@/lib/sign-in";
import { openWorkspace, sessionOf, startSession, type Workspace } from "@/lib/workspaces";

const devicesSchema = z.array(
  z.object({ token: z.string(), userAgent: z.string().nullish(), updatedAt: z.coerce.date() }),
);
const passkeysSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string().nullish(),
    createdAt: z.coerce.date().nullish(),
  }),
);
const accountsSchema = z.array(z.object({ providerId: z.string() }));
const pairingSchema = z.object({
  addresses: z.array(z.string()),
  code: z.string().nullable(),
  expiresAt: z.coerce.date().nullable(),
});
const authenticatorSchema = z.object({
  user: z.object({ twoFactorEnabled: z.boolean().nullish() }),
});
const setupSchema = z.object({ totpURI: z.string(), backupCodes: z.array(z.string()) });
const backupCodesSchema = z.object({ backupCodes: z.array(z.string()) });

/** Asks the auth server as the signed-in person; a refusal throws its code. */
export async function askAs(workspace: Workspace, path: string, body?: object) {
  // The sign-in goes nowhere before the address proved itself.
  const origin = await doorOf(workspace).wait();
  const answer = await ask(origin, path, (await sessionOf(workspace.id)) ?? "", body);
  if (!answer.ok) throw refusalOf(answer);
  return answer;
}

/** The person's own sign-in on the server, asked with this phone's session. */
export function useAuthCalls(): AuthCalls {
  const { workspace } = useSession();
  return useMemo<AuthCalls>(
    () => ({
      devices: async () => devicesSchema.parse((await askAs(workspace, "/list-sessions")).raw),
      passkeys: async () =>
        passkeysSchema.parse((await askAs(workspace, "/passkey/list-user-passkeys")).raw),
      accounts: async () => accountsSchema.parse((await askAs(workspace, "/list-accounts")).raw),
      signOutDevice: (token) => askAs(workspace, "/revoke-session", { token }),
      signOutOthers: () => askAs(workspace, "/revoke-other-sessions", {}),
      removePasskey: (id) => askAs(workspace, "/passkey/delete-passkey", { id }),
      changePassword: async ({ current, next }) => {
        const { cookie } = await askAs(workspace, "/change-password", {
          currentPassword: current,
          newPassword: next,
          // Whoever knew the old password may still be signed in somewhere.
          revokeOtherSessions: true,
        });
        // This phone's own sign-in was replaced with the others.
        await startSession(workspace.id, cookie);
      },
      setPassword: (newPassword) => askAs(workspace, "/password/set", { newPassword }),
      pairingCode: async () =>
        pairingSchema.parse((await askAs(workspace, "/phone/pairing-code", {})).raw),
      authenticator: async () =>
        authenticatorSchema.parse((await askAs(workspace, "/get-session")).raw).user
          .twoFactorEnabled === true,
      startAuthenticator: async (given) => {
        const { raw } = await askAs(workspace, "/two-factor/enable", given);
        const { totpURI, backupCodes } = setupSchema.parse(raw);
        return { uri: totpURI, backupCodes };
      },
      finishAuthenticator: async (code) => {
        const { cookie } = await askAs(workspace, "/two-factor/verify-totp", { code });
        await startSession(workspace.id, cookie);
      },
      stopAuthenticator: async (password) => {
        const { cookie } = await askAs(workspace, "/two-factor/disable", { password });
        await startSession(workspace.id, cookie);
      },
      newBackupCodes: async (password) => {
        const { raw } = await askAs(workspace, "/two-factor/generate-backup-codes", { password });
        return backupCodesSchema.parse(raw).backupCodes;
      },
    }),
    [workspace],
  );
}

export function useDevices(refetchInterval?: number) {
  return useAuthDevices(useAuthCalls(), refetchInterval);
}

/** The token by which the server lists this phone among the devices. */
export const phoneToken = async (id: string): Promise<string | null> =>
  sessionTokenOf((await sessionOf(id)) ?? "");

/** Opens the workspace anew with the sign-in this phone keeps now, in place of the one before. */
export function useNewSignIn() {
  const { workspace } = useSession();
  return () => openWorkspace(workspace.origin, workspace.addresses);
}

/**
 * Runs a new sign-in over the open one and closes the old one, so the device list shows this phone
 * once. `other` when somebody else signed in, whose sign-in is then closed and the old one kept.
 */
export async function signInAgain<Problem>(
  workspace: Workspace,
  personId: string,
  signIn: () => Promise<Problem | null>,
): Promise<Problem | "other" | null> {
  const before = (await sessionOf(workspace.id)) ?? "";
  const problem = await signIn();
  if (problem !== null) return problem;
  const after = (await sessionOf(workspace.id)) ?? "";
  if (after === before) return null;
  const who = await readPerson(workspace);
  if (who !== "unknown" && who?.id !== personId) {
    await ask(workspace.origin, "/sign-out", after, {}).catch(() => undefined);
    await startSession(workspace.id, before);
    return "other";
  }
  const token = sessionTokenOf(before);
  if (token)
    await ask(workspace.origin, "/revoke-session", after, { token }).catch(() => undefined);
  return null;
}
