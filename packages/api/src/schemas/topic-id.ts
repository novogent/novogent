// Kept free of zod so a route's search check and the topic tabs can import it without pulling zod
// into the shell.

/** The ids Hermes stores a Bot's sessions under, which name its topics. */
export const TOPIC_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;

/** How a tab names the topic in front of the person (`presenceInputSchema.viewing`). */
export const topicView = (botId: string, topic: string): string => `${botId}/${topic}`;

/** The longest topic title, as the server writes it. */
export const TOPIC_TITLE_MAX = 80;
