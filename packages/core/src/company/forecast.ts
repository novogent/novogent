/**
 * The day a monthly limit is reached if spending goes on at this month's daily rate so far, or
 * null when that falls after the month ends or nothing is spent to measure a rate by. A limit
 * already reached gives `now`. `month` is the local month the spend is counted in, `2026-12`.
 */
export function limitReachedOn({
  spentCents,
  limitCents,
  month,
  now,
}: {
  spentCents: number;
  limitCents: number;
  month: string;
  now: number;
}): Date | null {
  const parts = /^(\d{4})-(\d{2})$/.exec(month);
  if (!parts) return null;
  const year = Number(parts[1]);
  const index = Number(parts[2]) - 1;
  const start = new Date(year, index, 1).getTime();
  const end = new Date(year, index + 1, 1).getTime();
  if (spentCents >= limitCents) return new Date(now);
  const elapsed = now - start;
  if (spentCents <= 0 || elapsed <= 0) return null;
  const reached = now + ((limitCents - spentCents) * elapsed) / spentCents;
  return reached < end ? new Date(reached) : null;
}
