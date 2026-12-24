import { sessionTokenOf } from "@novogent/core/cookies";
import { type AuthCalls, AuthRefusal, useAuthDevices } from "@novogent/core/queries";
import { useMemo } from "react";
import { z } from "zod";

import { doorOf } from "@/lib/address";
import { useSession } from "@/lib/session";
import { ask, readPerson } from "@/lib/sign-in";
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

/** Asks the auth server as the signed-in person; a refusal throws its code. */
export async function askAs(workspace: Workspace, path: string, body?: object) {
  // The sign-in goes nowhere before the address proved itself.
  const origin = await doorOf(workspace).wait();
  const answer = await ask(origin, path, (await sessionOf(workspace.id)) ?? "", body);
  if (!answer.ok) {
    const code = answer.body?.code;
    throw new AuthRefusal(typeof code === "string" ? code : undefined);
  }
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
