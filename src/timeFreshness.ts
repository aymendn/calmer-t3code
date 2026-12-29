const FRESH_MS = 2 * 60_000;
const FADED_MS = 60 * 60_000;

/** 1 up to two minutes old, 0 from an hour on. Logarithmic, so it fades at the pace the label reads. */
export function timeFreshness(timestamp: string, nowMs: number): number {
  const age = nowMs - Date.parse(timestamp);
  if (Number.isNaN(age)) return 0;
  const faded = Math.log(Math.max(age, FRESH_MS) / FRESH_MS) / Math.log(FADED_MS / FRESH_MS);
  return Math.max(0, 1 - faded);
}
