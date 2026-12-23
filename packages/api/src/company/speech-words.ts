import type { Database } from "@novogent/db";
import { speechWords } from "@novogent/db/schema/speech";
import { eq } from "drizzle-orm";

import { speechWordsSchema, type SpeechWord } from "../schemas/voice";

/** The words a person taught speech-to-text, in the order they added them. */
export async function speechWordsOf(db: Database, userId: string): Promise<SpeechWord[]> {
  const [row] = await db
    .select({ words: speechWords.words })
    .from(speechWords)
    .where(eq(speechWords.userId, userId));
  const kept = speechWordsSchema.safeParse(row?.words ?? []);
  return kept.success ? kept.data : [];
}

/** Keeps the list as given; a word named twice stays once, as it was named last. */
export async function keepSpeechWords(
  db: Database,
  userId: string,
  given: readonly SpeechWord[],
): Promise<SpeechWord[]> {
  const words = [...new Map(given.map((each) => [each.word, each])).values()];
  await db
    .insert(speechWords)
    .values({ userId, words })
    .onConflictDoUpdate({ target: speechWords.userId, set: { words } });
  return words;
}
