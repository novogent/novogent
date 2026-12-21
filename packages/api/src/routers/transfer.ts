import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { LastOwner, OwnerNotFound, OwnerUnchanged, writeOwnerIn } from "../company/owner";
import { ApprovalsNeedAPerson, PolicyConflict, PolicyTooLong } from "../company/policy";
import { exportSettings, importSettings, SettingsNeedHermes } from "../company/transfer";
import { protectedProcedure, superadminProcedure } from "../index";
import { POLICY_MAX_CHARS } from "../schemas/company";
import {
  setOwnerInputSchema,
  SETTINGS_FILE_MAX_BYTES,
  settingsFileSchema,
  settingsImportSchema,
} from "../schemas/transfer";

// Moving a company and its owners (ADR-024, ADR-023): the company's settings as a file one
// Novogent exports and another brings in, and who owns the installation. Bots move
// as their own Bot files (`botAdmin.export` and `botAdmin.import`).

export const transferRouter = {
  /** The company's settings as a file: the policy, goals, the Bots' lines and entries, budgets. */
  exportSettings: protectedProcedure
    .output(z.object({ file: z.file() }))
    .handler(async ({ context }) => {
      const settings = await exportSettings(context.db);
      return {
        file: new File([JSON.stringify(settings, null, 2)], "novogent-settings.json", {
          type: "application/json",
        }),
      };
    }),

  /** Brings a settings file in as the superadmin's own changes, each in the change log. */
  importSettings: superadminProcedure
    .input(z.object({ file: z.file().max(SETTINGS_FILE_MAX_BYTES) }))
    .output(settingsImportSchema)
    .errors({
      NOT_SETTINGS: { status: 422 },
      TOO_LONG: { status: 422, data: z.object({ chars: z.number(), max: z.number() }) },
      HERMES_UNREACHABLE: { status: 503 },
    })
    .handler(async ({ context, input, errors }) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await input.file.text());
      } catch {
        throw errors.NOT_SETTINGS();
      }
      const file = settingsFileSchema.safeParse(parsed);
      if (!file.success) throw errors.NOT_SETTINGS();
      const actor = context.actor;
      return importSettings(context.db, context.hermes, actor, file.data, () => undefined).catch(
        (error: unknown) => {
          if (error instanceof PolicyConflict)
            throw new ORPCError("CONFLICT", { message: error.message });
          if (error instanceof SettingsNeedHermes) throw errors.HERMES_UNREACHABLE();
          if (error instanceof PolicyTooLong)
            throw errors.TOO_LONG({ data: { chars: error.chars, max: POLICY_MAX_CHARS } });
          if (error instanceof ApprovalsNeedAPerson)
            throw new ORPCError("FORBIDDEN", { message: error.message });
          throw error;
        },
      );
    }),

  /**
   * Makes a person with an account an owner of the installation, or a member again; an owner may
   * step down too, while another owner remains. The change log's undo puts either back.
   */
  setOwner: superadminProcedure
    .input(setOwnerInputSchema)
    .output(z.object({ userId: z.string(), owner: z.boolean() }))
    .errors({ NOT_FOUND: {}, UNCHANGED: { status: 409 }, LAST_OWNER: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const actor = context.actor;
      await context.db
        .transaction((tx) => writeOwnerIn(tx, actor, input.userId, input.owner), {
          behavior: "immediate",
        })
        .catch((error: unknown) => {
          if (error instanceof OwnerNotFound) throw errors.NOT_FOUND();
          if (error instanceof OwnerUnchanged) throw errors.UNCHANGED();
          if (error instanceof LastOwner) throw errors.LAST_OWNER();
          throw error;
        });
      return input;
    }),
};
