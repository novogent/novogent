// Kept free of zod and of the other schemas so a client can recognise a group's page without
// loading the group contract.

/** A group's id: Hermes's room identifier, which Novogent mints as `g-…` for the groups it makes. */
export const GROUP_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

/** How a tab names the group in front of the person (`presenceInputSchema.viewing`). */
export const groupView = (groupId: string): string => `group/${groupId}`;
