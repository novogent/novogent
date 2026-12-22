import { accessChanged } from "@novogent/auth/bot-access";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { ReportingCycle } from "../company/organization";
import { LastOwner, OwnerNotFound, OwnerUnchanged, writeOwnerIn } from "../company/owner";
import { ApprovalsNeedAPerson, PolicyConflict, PolicyTooLong } from "../company/policy";
import {
  exportSettings,
  importSettings,
  SettingsNeedHermes,
  SettingsNeedMapping,
} from "../company/transfer";
import { signedInOwnerProcedure, superadminProcedure } from "../index";
import { hookSecretsLeft } from "../routines/hook-secrets";
import { POLICY_MAX_CHARS } from "../schemas/company";
import { routineRefSchema } from "../schemas/routines";
import {
  setOwnerInputSchema,
  SETTINGS_FILE_MAX_BYTES,
  settingsChoicesSchema,
  settingsFileSchema,
  settingsImportSchema,
  settingsMappingSchema,
} from "../schemas/transfer";

// Moving a company and its owners (ADR-024, ADR-023): the company's settings as a file one
// Novogent exports and another brings in, and who owns the installation. Bots move
// as their own Bot files (`botAdmin.export` and `botAdmin.import`).

export const transferRouter = {
  /** The company's settings as a file: the policy, goals, the Bots' lines and entries, budgets. */
  exportSettings: superadminProcedure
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
    .input(
      z.strictObject({
        file: z.file().max(SETTINGS_FILE_MAX_BYTES),
        mapping: settingsMappingSchema.optional(),
      }),
    )
    .output(settingsImportSchema)
    .errors({
      NOT_SETTINGS: { status: 422 },
      MAPPING_REQUIRED: { status: 422, data: settingsChoicesSchema },
      REPORTING_CYCLE: { status: 422 },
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
      return importSettings(context, actor, file.data, () => undefined, input.mapping).catch(
        (error: unknown) => {
          if (error instanceof PolicyConflict)
            throw new ORPCError("CONFLICT", { message: error.message });
          if (error instanceof SettingsNeedHermes) throw errors.HERMES_UNREACHABLE();
          if (error instanceof SettingsNeedMapping)
            throw errors.MAPPING_REQUIRED({ data: error.choices });
          if (error instanceof ReportingCycle) throw errors.REPORTING_CYCLE();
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
   * step down too, while another owner remains. The change log's undo puts either back. `webhooks`
   * is what `webhooksLeft` answers after it.
   */
  setOwner: signedInOwnerProcedure
    .input(setOwnerInputSchema)
    .output(
      z.object({ userId: z.string(), owner: z.boolean(), webhooks: z.array(routineRefSchema) }),
    )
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
      accessChanged(context.db);
      return { ...input, webhooks: await hookSecretsLeft(context.db) };
    }),

  /**
   * The routines somebody who is no owner any more can still start from outside, because they know
   * the webhook's secret: it holds until `routines.saveHook` makes a new one. The undo of a
   * promotion leaves such routines too, so the list is read and not only answered by `setOwner`.
   */
  webhooksLeft: superadminProcedure
    .output(z.array(routineRefSchema))
    .handler(({ context }) => hookSecretsLeft(context.db)),
};
