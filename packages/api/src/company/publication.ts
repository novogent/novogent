import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { botIdSchema } from "../schemas/bots";
import { POLICY_FIELDS, operatingPolicySchema, policyAppliedSchema } from "../schemas/company";
import { timezoneSchema } from "../schemas/time-zone";
import { hostTarget } from "./callbacks";
import { BindingError } from "./bindings";
import { holdsPromptFiles, workspaceFile, writePromptFile } from "./files";
import { applyHomePolicy, changedFields, checkLength } from "./policy";

// The connection chooses the installation and the receiving Hermes chooses its own workspace.
// A per-Bot section can travel only with a member of this verified roster.
const recipient = hostTarget.extend({
  botId: botIdSchema,
  role: z.string().nullable(),
  ratings: z.string().nullable(),
});

export const publication = z
  .strictObject({
    kind: z.literal("publish"),
    revision: z.uuid(),
    members: z.array(recipient).min(1),
    policy: operatingPolicySchema,
    directory: z.string(),
    goals: z.string(),
    /** What Bots never do, as the plugin reads it (never-file.ts). */
    never: z.string(),
    /** The company's time zone, for the reviews this home keeps. */
    zone: timezoneSchema,
  })
  .refine(
    ({ members, policy }) =>
      new Set(members.map((member) => member.name)).size === members.length &&
      new Set(members.map((member) => member.proof)).size === members.length &&
      new Set(members.map((member) => member.botId)).size === members.length &&
      (!policy.reviewBot || members.some((member) => member.botId === policy.reviewBot)),
  );

export type Publication = z.infer<typeof publication>;

export const published = z.strictObject({
  kind: z.literal("publish"),
  revision: z.uuid(),
  applied: policyAppliedSchema.extend({ failed: z.array(botIdSchema) }),
});

const latest = new WeakMap<HermesHub, Publication>();
const pending = new WeakMap<HermesHub, Promise<unknown>>();

function sections(members: Publication["members"], key: "role" | "ratings") {
  return JSON.stringify(
    Object.fromEntries(
      members.flatMap((member) => (member[key] === null ? [] : [[member.botId, member[key]]])),
    ),
    null,
    2,
  );
}

function sameMembers(before: Publication, next: Publication) {
  return (
    before.members.length === next.members.length &&
    next.members.every((member) =>
      before.members.some(
        ({ botId, name, proof }) =>
          botId === member.botId && name === member.name && proof === member.proof,
      ),
    )
  );
}

/** A superseded socket may finish a file write, but can never publish over its replacement. */
export async function publishAt(
  hub: HermesHub,
  identity: string,
  value: Publication,
  signal: AbortSignal,
  primary: boolean,
) {
  const prior = pending.get(hub);
  const write = (prior ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      const { policy, members, revision } = value;
      checkLength(policy);
      const check = () => {
        signal.throwIfAborted();
        if (!holdsPromptFiles(hub)) throw new BindingError("unreachable");
      };
      const verify = async () => {
        check();
        const { profiles, identity: seen } = await hub.discover(members.map(({ name }) => name));
        if (
          seen !== identity ||
          profiles.length !== members.length ||
          !members.every(({ name, proof }) =>
            profiles.some((row) => row.profile.name === name && row.proof === proof),
          )
        )
          throw new BindingError("changed");
        check();
      };
      await verify();
      const before = latest.get(hub);
      latest.delete(hub);
      // No action may use this marker until its matching acknowledgement reaches the company.
      await writePromptFile(
        hub,
        "authority.json",
        JSON.stringify({ revision, hold: policy.holdSends }),
      );
      check();
      await writePromptFile(
        hub,
        "workspace.json",
        workspaceFile(
          hub.workspace,
          members.map(({ name, botId }) => ({
            profile: { name },
            botId,
            main: primary && name === "default",
          })),
        ),
      );
      await writePromptFile(hub, "never.json", value.never);
      await writePromptFile(hub, "goals.md", value.goals);
      await writePromptFile(hub, "directory.md", value.directory);
      await writePromptFile(hub, "roles.json", sections(members, "role"));
      await writePromptFile(hub, "card-ratings.json", sections(members, "ratings"));
      check();
      const fields =
        before && sameMembers(before, value)
          ? changedFields(before.policy, policy)
          : [...POLICY_FIELDS];
      const changedSections =
        !before ||
        before.directory !== value.directory ||
        before.goals !== value.goals ||
        sections(before.members, "role") !== sections(members, "role") ||
        sections(before.members, "ratings") !== sections(members, "ratings");
      const applied = await applyHomePolicy(
        hub,
        members,
        { after: policy, fields, zone: value.zone },
        changedSections,
      );
      await verify();
      if (applied.written && applied.everyBot && applied.failed.length === 0)
        latest.set(hub, value);
      return applied;
    });
  pending.set(hub, write);
  try {
    return await write;
  } finally {
    if (pending.get(hub) === write) pending.delete(hub);
  }
}
