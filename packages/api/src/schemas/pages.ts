import { z } from "zod";

import { botIdSchema } from "@novogent/api/schemas/bots";

// What a page a Bot drew in a reply looks like on the person's screen, measured by the frame that
// draws it. The page's own script can post anything, so a finding carries numbers and colours only,
// never words that would reach the Bot's next turn. Every client imports these, so they hold zod only.

const px = z.number().int().min(0).max(20_000);
const count = z.number().int().min(1).max(1000);
const hex = z.string().regex(/^#[0-9a-f]{6}$/);

/** One fault a page shows, in figures. */
export const pageProblemSchema = z.discriminatedUnion("kind", [
  /** The page is `by` px wider than its frame, so it scrolls sideways. */
  z.object({ kind: z.literal("overflow"), by: px }),
  /** `count` pieces of text stand closer than they should to the card's edge, the nearest at `gap` px. */
  z.object({ kind: z.literal("edge"), gap: px, count }),
  /** `count` pieces of text are hard to read on their ground; the colours are the worst pair's. */
  z.object({
    kind: z.literal("contrast"),
    ratio: z.number().min(1).max(21),
    ink: hex,
    ground: hex,
    count,
  }),
  /** `count` icons name nothing in the icon set, so they draw nothing. */
  z.object({ kind: z.literal("icon"), count }),
]);
export type PageProblem = z.infer<typeof pageProblemSchema>;

/** What one drawing of a page found, at the width and in the theme it was drawn; often nothing. */
export const pageFindingsSchema = z.object({
  width: px,
  scheme: z.enum(["light", "dark"]),
  problems: z.array(pageProblemSchema).max(8),
});
export type PageFindings = z.infer<typeof pageFindingsSchema>;

const version = z.string().min(1).max(64);

/** The page a reply drew: a version of a view, or the file a preview line names, as it stood. */
export const drawnPageSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("view"), version }),
  z.object({ kind: z.literal("file"), path: z.string().min(1).max(4096), version }),
]);
export type DrawnPage = z.infer<typeof drawnPageSchema>;

export const pageDrawnInputSchema = z.object({
  botId: botIdSchema,
  page: drawnPageSchema,
  findings: pageFindingsSchema,
});

/** A page a Bot asks to have drawn before it sends the reply that shows it. */
export const pageProofSchema = z.object({
  page: z.string(),
  /** The page's Tailwind classes and icons, as the server compiled them. */
  css: z.string(),
  data: z.unknown(),
  /** Drawn without network, as a view is in a reply: its template may come from somebody else. */
  offline: z.boolean(),
});
export type PageProof = z.infer<typeof pageProofSchema>;

export const pageProofIdSchema = z.uuid();
export const pageProvedInputSchema = z.object({
  id: pageProofIdSchema,
  /** One for each theme that was drawn to its end; none when the page never came to rest. */
  findings: z.array(pageFindingsSchema).max(2),
});
