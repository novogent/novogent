export const activity = {
  title: "Activity",
  intro: "What your Bots did, and when.",
  between: {
    title: "Between Bots",
    intro_one: "What your Bots asked each other in the last day.",
    intro_other: "What your Bots asked each other in the last {{count}} days.",
    empty: "No Bot has asked another one anything lately.",
    loadFailed: "Can’t load what your Bots asked each other right now.",
    unread: "{{names}} can’t be read right now, so something may be missing.",
    earlier: "Show earlier",
    forCard: "For “{{title}}”",
    answer: "Answer from {{name}}",
    why: "Why there is no answer",
    line: {
      answered: "{{from}} asked {{to}}",
      waiting: "{{from}} waits for {{to}}",
      elsewhere: "{{from}} asked {{to}}",
      failed: "{{from}} got no answer from {{to}}",
      told: "{{from}} wrote to {{to}}",
    },
    note: {
      waiting: "No answer yet.",
      elsewhere: "The answer came later, in the chat of {{to}}.",
      failed: "The question ended without an answer.",
      told: "No answer was asked for.",
    },
  },
};
