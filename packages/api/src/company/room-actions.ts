import { groups, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

export const roomAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("capabilities") }),
  z.strictObject({
    op: z.literal("invite"),
    scope: groups.peerScopeSchema,
    digest: groups.peerTargetSchema.shape.capability_digest,
  }),
  z.strictObject({
    op: z.literal("revoke"),
    scope: groups.peerScopeSchema,
    grant: groups.peerInviteSchema.shape.grant,
  }),
]);
export const roomResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("capabilities"),
    capabilities: groups.roomLinkCapabilitiesSchema,
  }),
  z.strictObject({ op: z.literal("invite"), invite: groups.peerInviteSchema }),
  z.strictObject({ op: z.literal("revoke") }),
]);
export type RoomAction = z.infer<typeof roomAction>;
export type RoomResult = z.infer<typeof roomResult>;

/** Only this profile can lend a seat. The room owner registers grants on its own gateway. */
export async function executeRoom(
  hub: HermesHub,
  profile: string,
  action: RoomAction,
): Promise<RoomResult> {
  const { op } = action;
  switch (op) {
    case "capabilities":
      return { op, capabilities: await groups.roomLinkCapabilities(hub, profile) };
    case "invite":
      return { op, invite: await groups.invitePeer(hub, profile, action.scope, action.digest) };
    case "revoke":
      await groups.revokePeer(hub, profile, action.grant, action.scope);
      return { op };
  }
}
