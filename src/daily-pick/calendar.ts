const DAY_MS = 24 * 60 * 60 * 1000;
/** Earlier days a player can still catch up on. */
export const PAST_DAYS = 6;

const parisDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar day in Paris, as `YYYY-MM-DD`. */
export function dayOf(now: Date): string {
  return parisDay.format(now);
}

/** Whole days since 1970-01-01, or null when the text is not a real calendar day. */
export function dayNumber(day: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) return null;
  return time / DAY_MS;
}

/** The days open to players, today first. */
export function openDays(now: Date): readonly string[] {
  const today = dayNumber(dayOf(now)) ?? 0;
  return Array.from({ length: PAST_DAYS + 1 }, (_, back) =>
    new Date((today - back) * DAY_MS).toISOString().slice(0, 10),
  );
}
