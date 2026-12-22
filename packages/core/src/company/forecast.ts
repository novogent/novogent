import { dayStart } from "../reader-clock.ts";

/**
 * The day a monthly limit is reached if spending goes on at this month's daily rate so far, or
 * null when that falls after the month ends or nothing is spent to measure a rate by. A limit
 * already reached gives `now`. `month` is the month the spend is counted in, `2026-12`, on the
 * clock of `zone`, the server's.
 */
export function limitReachedOn({
  spentCents,
  limitCents,
  month,
  now,
  zone,
}: {
  spentCents: number;
  limitCents: number;
  month: string;
  now: number;
  zone?: string;
}): Date | null {
  const parts = /^(\d{4})-(\d{2})$/.exec(month);
  if (!parts) return null;
  const start = dayStart(`${month}-01`, zone);
  const following = new Date(Date.UTC(Number(parts[1]), Number(parts[2]), 1));
  const end = dayStart(following.toISOString().slice(0, 10), zone);
  if (spentCents >= limitCents) return new Date(now);
  const elapsed = now - start;
  if (spentCents <= 0 || elapsed <= 0) return null;
  const reached = now + ((limitCents - spentCents) * elapsed) / spentCents;
  return reached < end ? new Date(reached) : null;
}
