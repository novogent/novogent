/** The author id of a signed-in person, as Bots and their memory know them (ADR-026). */
export const personId = (userId: string): string => `person:${userId}`;
