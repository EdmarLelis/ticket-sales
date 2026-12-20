const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function daysFromNow(days: number): string {
  return new Date(Date.now() + days * DAY_IN_MS).toISOString();
}
