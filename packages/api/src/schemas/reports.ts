import { z } from "zod";

import { botIdSchema } from "./bots.ts";

import { goalAimSchema, goalIdSchema, measurementSchema } from "./goals.ts";

/** The weekly review, the nightly review, or any other report a Bot publishes. */
export const reportKindSchema = z.enum(["weekly_review", "nightly_review", "report"]);
export type ReportKind = z.infer<typeof reportKindSchema>;

/** The routines Novogent keeps on the review Bot: its two reviews and the morning brief. */
export const reviewKindSchema = z.enum(["weekly_review", "nightly_review", "morning_brief"]);
export type ReviewKind = z.infer<typeof reviewKindSchema>;

export const reportIdSchema = z.string().regex(/^[\w-]{1,64}$/);

/** A report in the list: what it is, who published it and when (ms). */
export const reportSummarySchema = z.object({
  id: reportIdSchema,
  kind: reportKindSchema,
  botId: botIdSchema,
  title: z.string(),
  /**
   * The start of its body as Markdown, at most 1,000 characters, from which a client reads its
   * opening line (`openingLine` in @novogent/core).
   */
  opening: z.string(),
  at: z.number(),
});
export type ReportSummary = z.infer<typeof reportSummarySchema>;

/** A report with its Markdown body, as its Bot wrote it, and the Kanban card it is about. */
export const reportViewSchema = reportSummarySchema.extend({
  body: z.string(),
  cardId: z.string().nullable(),
});
export type ReportView = z.infer<typeof reportViewSchema>;

/**
 * One goal's line on a weekly scorecard: its value that week and the week before, its target, and
 * how it stood when the week ended (now, for this week).
 */
export const scorecardLineSchema = goalAimSchema.extend({
  goalId: goalIdSchema,
  title: z.string(),
  thisWeek: measurementSchema.nullable(),
  lastWeek: measurementSchema.nullable(),
});
export type ScorecardLine = z.infer<typeof scorecardLineSchema>;

/** A week's scorecard, composed from the goals' measurements when it is read. */
export const scorecardSchema = z.object({
  /** When the week began (ms): Monday at midnight on the server's clock. */
  weekStart: z.number(),
  lines: z.array(scorecardLineSchema),
});
export type Scorecard = z.infer<typeof scorecardSchema>;

/** A week a scorecard can be read for, with how many of its goals were measured in it. */
export const scorecardWeekSchema = z.object({
  weekStart: z.number(),
  measured: z.number().int(),
  goals: z.number().int(),
});

/** The Reports screen: the weeks with a scorecard, newest first, and the reports Bots published. */
export const reportsStateSchema = z.object({
  scorecards: z.array(scorecardWeekSchema),
  reports: z.array(reportSummarySchema),
  /** The Bot that runs the weekly and nightly reviews; null when none does. */
  reviewBot: botIdSchema.nullable(),
  policyUpdatedAt: z.number().nullable(),
});
export type ReportsState = z.infer<typeof reportsStateSchema>;

export const reportsListInputSchema = z.object({
  limit: z.number().int().min(1).max(100).default(50),
});

export const scorecardInputSchema = z.object({ weekStart: z.number().int().optional() });
