export const CLOCK = Symbol('CLOCK');

/** The current time, injectable so tests can move it. */
export interface Clock {
  now(): Date;
}

/** The ongoing month in `timeZone`, as `YYYY-MM`. */
export function ongoingMonth(clock: Clock, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(clock.now());
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}`;
}
