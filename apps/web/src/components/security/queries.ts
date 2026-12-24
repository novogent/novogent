import { useQuery } from "@tanstack/react-query";
import z from "zod";

import { authClient } from "@/lib/auth-client";
import { errorCodeOf } from "@novogent/core/queries";

/** A refusal from the auth server, carrying its field-free code. */
export class AuthRefusal extends Error {
  constructor(readonly code: string | undefined) {
    super(code ?? "UNKNOWN");
  }
}

/** The auth client answers `{ data, error }`; queries and mutations want a value or a throw. */
async function unwrap<T>(answer: Promise<{ data: T | null; error: object | null }>): Promise<T> {
  const { data, error } = await answer;
  if (error || data === null) throw new AuthRefusal(error ? errorCodeOf(error) : undefined);
  return data;
}

/** Every auth query below sits under this key, so a new sign-in refreshes them together. */
export const AUTH_KEY = ["auth"] as const;

const options = { retry: false, meta: { ownErrorState: true } } as const;

/** The signed-in devices, looked at again every `refetchInterval` ms. Only a recent sign-in may. */
export function useDevices(refetchInterval?: number) {
  return useQuery({
    queryKey: [...AUTH_KEY, "devices"],
    queryFn: () => unwrap(authClient.listSessions()),
    refetchInterval,
    ...options,
  });
}

export function usePasskeys() {
  return useQuery({
    queryKey: [...AUTH_KEY, "passkeys"],
    queryFn: () => unwrap(authClient.passkey.listUserPasskeys()),
    ...options,
  });
}

/** Whether the account has a password, the fallback to its passkeys. */
export function useHasPassword() {
  return useQuery({
    queryKey: [...AUTH_KEY, "accounts"],
    queryFn: async () =>
      (await unwrap(authClient.listAccounts())).some(
        (account) => account.providerId === "credential",
      ),
    ...options,
  });
}

/** Sets the fallback password of an account that has none (packages/auth/src/password.ts). */
export function setFallbackPassword(newPassword: string): Promise<unknown> {
  return unwrap(
    authClient
      .$fetch("/password/set", { method: "POST", body: { newPassword }, throw: false })
      .then((answer) => answerSchema.parse(answer)),
  );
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

/** A one-time code that signs a phone in (packages/auth/src/phone.ts), null where none can come. */
export function makePairingCode() {
  return unwrap(
    authClient
      .$fetch("/phone/pairing-code", { method: "POST", body: {}, throw: false })
      .then((answer) => pairingSchema.parse(answer)),
  );
}

const answerSchema = z.object({
  data: z.object({ status: z.boolean() }).nullable(),
  error: z.object({ code: z.string().optional() }).nullable(),
});

export { unwrap };
