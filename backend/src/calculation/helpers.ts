export const sum = <T>(items: T[], of: (item: T) => number) =>
  items.reduce((total, item) => total + of(item), 0);

/** The year of a `YYYY-MM` month or a `YYYY-MM-DD` date. */
export const yearOf = (date: string) => Number(date.slice(0, 4));

/** The calendar month before `month`, both as `YYYY-MM`. */
export function previousMonth(month: string): string {
  // Months count from 0 in Date, so this is the previous one, also in January.
  const previous = new Date(Date.UTC(yearOf(month), Number(month.slice(5)) - 2));
  return previous.toISOString().slice(0, 7);
}
