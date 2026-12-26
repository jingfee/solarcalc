export const sum = <T>(items: T[], of: (item: T) => number) =>
  items.reduce((total, item) => total + of(item), 0);

/** The year of a `YYYY-MM` month or a `YYYY-MM-DD` date. */
export const yearOf = (date: string) => Number(date.slice(0, 4));
