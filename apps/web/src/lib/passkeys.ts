import z from "zod";

import { authClient } from "./auth-client";
import { errorCodeOf } from "@novogent/core/queries";

const IP_HOST = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i;

/**
 * Whether this page can use passkeys: a secure context with WebAuthn, on a named address (a
 * passkey belongs to a domain, never an IP address). The desktop app signs in with a password
 * for now, since its window has no passkey prompt on Linux and needs a per-company domain grant
 * on macOS.
 */
export function passkeysWorkHere(): boolean {
  if (typeof window === "undefined" || window.novogentDesktop !== undefined) return false;
  return (
    window.isSecureContext &&
    typeof window.PublicKeyCredential === "function" &&
    !IP_HOST.test(window.location.hostname)
  );
}

/** Whether the browser can offer passkeys in the email field's suggestions. */
export async function passkeyAutofillWorks(): Promise<boolean> {
  if (!passkeysWorkHere()) return false;
  try {
    return (await window.PublicKeyCredential.isConditionalMediationAvailable?.()) === true;
  } catch {
    return false;
  }
}

/** Codes of a passkey prompt that the person closed, or that a newer prompt replaced. */
export const PASSKEY_CANCELLED = new Set([
  "AUTH_CANCELLED",
  "REGISTRATION_CANCELLED",
  "ERROR_CEREMONY_ABORTED",
  "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
]);

const startedSchema = z.object({
  data: z.object({ ticket: z.string().min(1) }).nullable(),
  error: z.object({ code: z.string().optional() }).nullable(),
});

/**
 * Creates an account with a passkey: the server checks the name, email and invitation and answers
 * with a short-lived ticket, then the passkey prompt runs and the account is created signed in.
 * Returns the error code of the step that failed, or `null`.
 */
export async function signUpWithPasskey(input: {
  name: string;
  email: string;
  invitation?: string;
  ownerCode?: string;
}): Promise<string | null> {
  const answer = startedSchema.safeParse(
    await authClient.$fetch("/sign-up/passkey", { method: "POST", body: input, throw: false }),
  );
  if (!answer.success) return "UNKNOWN";
  const { data, error } = answer.data;
  if (!data) return error?.code ?? "UNKNOWN";
  const registered = await authClient.passkey.addPasskey({
    context: data.ticket,
    createSession: true,
  });
  return registered.error ? (errorCodeOf(registered.error) ?? "UNKNOWN") : null;
}
