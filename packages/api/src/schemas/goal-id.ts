// Kept free of zod and of the other schemas so a client can read a goal's id in a reply without
// loading the goals contract.

/** A goal's or project's id, as Bots name it in their tools. */
export const GOAL_ID_PATTERN = /^(goal|proj)-[a-z0-9]{6,32}$/;
