const MONTH_NAME = new Intl.DateTimeFormat('sv-SE', { month: 'long', timeZone: 'UTC' });

/** November to March, when the time-of-use grid price differs from month to month. */
export function isWinterMonth(month: string): boolean {
  const number = Number(month.slice(5));
  return number >= 11 || number <= 3;
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The twelve months as `01` to `12` with their Swedish names. */
export const MONTH_NAMES = Array.from({ length: 12 }, (_, index) => ({
  number: String(index + 1).padStart(2, '0'),
  name: capitalised(MONTH_NAME.format(new Date(Date.UTC(2000, index)))),
}));

/** `2025-01` as `Januari 2025`. */
export function formatMonth(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5)) - 1]?.name} ${month.slice(0, 4)}`;
}

/** The calendar month before `month`, both as `YYYY-MM`. */
export function previousMonth(month: string): string {
  const previous = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 2));
  return previous.toISOString().slice(0, 7);
}
