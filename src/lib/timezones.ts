/**
 * Timezone helpers for local-time campaign scheduling (v1.3.0).
 * Uses only Intl — available in Workers, Node and browsers.
 */

/** Minutes east of UTC for `timeZone` at `instant` (e.g. 360 for Asia/Dhaka). */
export function tzOffsetMinutes(timeZone: string, instant: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60000);
}

/**
 * The most recent UTC instant, at or before `now`, at which the local
 * clock in `timeZone` read `target` ("HH:MM"). Returns null if the
 * inputs are unusable. Two-pass offset refinement handles DST edges
 * to within a minute in all but pathological cases.
 */
export function lastLocalInstant(timeZone: string, target: string, now: number): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(target.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh > 23 || mm > 59) return null;
  // Calendar date in the target zone right now.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const candidateFor = (dayShift: number): number => {
    const day = new Date(Date.UTC(get("year"), get("month") - 1, get("day") + dayShift));
    const guess = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, mm);
    const firstPass = guess - tzOffsetMinutes(timeZone, guess) * 60000;
    return guess - tzOffsetMinutes(timeZone, firstPass) * 60000;
  };
  const today = candidateFor(0);
  if (today <= now) return today;
  return candidateFor(-1);
}
