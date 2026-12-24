import { z } from "zod";

/** What a person may do in the company beside their Bots, in the order a screen lists it. */
export const PERMISSIONS = ["makeBots", "files", "budget", "invite"] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const permissionsSchema = z.object({
  makeBots: z.boolean(),
  files: z.boolean(),
  budget: z.boolean(),
  invite: z.boolean(),
});
export type Permissions = z.infer<typeof permissionsSchema>;

/** An account's state in the change log. */
export const accountValuesSchema = z.object({ open: z.boolean() });
export type AccountValues = z.infer<typeof accountValuesSchema>;

const userIdSchema = z.string().min(1).max(64);

/** A person of the company as an owner reads them. */
export const companyPersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  picture: z.string().nullable(),
  superadmin: z.boolean(),
  /** What they were given by name; an owner has everything beside it. */
  permissions: permissionsSchema,
  joinedAt: z.date(),
  /** Since when their account is closed; null while it is open. */
  closedAt: z.date().nullable(),
});
export type CompanyPerson = z.infer<typeof companyPersonSchema>;

/** `expected` is what the owner saw, so an edit never replaces a newer one unseen. */
export const setPermissionsInputSchema = z.object({
  userId: userIdSchema,
  permissions: permissionsSchema,
  expected: permissionsSchema,
});

export const setOpenInputSchema = z.object({ userId: userIdSchema, open: z.boolean() });
