import { z } from "zod";

/** A chosen companion never falls back to the primary, even when it leaves the company. */
export const installationChoiceSchema = z.union([z.literal("primary"), z.uuid()]);

export const machineLabel = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[\p{L}\p{M}\p{N} ._()-]+$/u);

export const machineSchema = z.strictObject({
  id: z.uuid(),
  identity: z.string().regex(/^[0-9a-f]{32}$/),
  label: machineLabel.nullable(),
  address: machineLabel.nullable(),
  version: z.string().max(64).nullable(),
  lastSeenAt: z.number().int().nullable(),
  primary: z.boolean(),
  state: z.enum(["online", "pending", "offline", "paused", "unpaired"]),
  capabilities: z.array(z.enum(["roster", "busyInput"])),
});
export type Machine = z.infer<typeof machineSchema>;

export const pairingRequest = z.union([
  z.strictObject({ label: machineLabel }),
  z.strictObject({ id: z.uuid() }),
]);
export type PairingRequest = z.infer<typeof pairingRequest>;

export const pairingGrant = z.strictObject({ code: z.string(), expiresAt: z.number().int() });

export const machineAction = z.union([
  z.strictObject({ id: z.uuid(), action: z.literal("rename"), label: machineLabel }),
  z.strictObject({ id: z.uuid(), action: z.enum(["disconnect", "reconnect", "revoke", "test"]) }),
]);
export type MachineAction = z.infer<typeof machineAction>;
