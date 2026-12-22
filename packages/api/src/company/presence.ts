import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { RosterWatch } from "../live/roster";
import { streamFrom } from "../live/stream";
import { botIdSchema } from "../schemas/bots";
import { sharedRosterBotSchema, type SharedRoster } from "../schemas/roster";
import { BindingError } from "./bindings";
import { hostTarget } from "./callbacks";

export const presenceMembers = z
  .array(
    hostTarget.extend({
      botId: botIdSchema,
      bindingId: z.uuid(),
      since: z.int(),
    }),
  )
  .min(1)
  .refine(
    (rows) =>
      new Set(rows.map((row) => row.botId)).size === rows.length &&
      new Set(rows.map((row) => row.name)).size === rows.length &&
      new Set(rows.map((row) => row.proof)).size === rows.length,
  );

// Split the snapshot at Bot boundaries. The company already owns the identity and image URL.
export const presenceFrame = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("bot"),
    bindingId: z.uuid(),
    state: sharedRosterBotSchema.omit({ bot: true }),
    section: z.string().nullable(),
  }),
  z.strictObject({ kind: z.literal("end"), sequence: z.int().nonnegative() }),
]);

export async function* followPresence(
  hub: HermesHub,
  installation: string,
  members: z.infer<typeof presenceMembers>,
  signal: AbortSignal,
): AsyncGenerator<z.infer<typeof presenceFrame>> {
  const targets = new Map(members.map((member) => [member.name, member]));
  const discover = async () => {
    const found = await hub.discover([...targets.keys()]);
    signal.throwIfAborted();
    if (found.identity !== installation || found.profiles.length !== members.length)
      throw new BindingError("changed");
    return found.profiles.map(({ profile, proof }) => {
      const member = targets.get(profile.name);
      if (!member || member.proof !== proof) throw new BindingError("changed");
      return {
        botId: member.botId,
        bindingId: member.bindingId,
        installationId: installation,
        main: false,
        profile,
        proof,
      };
    });
  };
  const watch = new RosterWatch(hub, {
    signal,
    discover,
    owner(name, at) {
      const current = targets.get(name);
      return current && at !== null && at >= current.since ? current.botId : undefined;
    },
  });
  let sequence = 0;
  for await (const roster of streamFrom<SharedRoster>(
    (listener) => watch.subscribe(listener),
    signal,
  )) {
    if (roster.status !== "ready") throw new BindingError("unreachable");
    await discover();
    for (const { bot, ...state } of roster.bots) {
      const member = targets.get(bot.profileName);
      if (!member || member.botId !== bot.id) throw new BindingError("changed");
      yield { kind: "bot", bindingId: member.bindingId, state, section: bot.section };
    }
    yield { kind: "end", sequence: sequence++ };
  }
}
