import { formatFetchedAt } from './fetched-at';

describe('formatFetchedAt', () => {
  const now = new Date(2026, 11, 28, 9, 0);

  it.each([
    [new Date(2026, 11, 28, 7, 5), 'idag 07:05'],
    [new Date(2026, 11, 27, 23, 59), 'igår 23:59'],
    [new Date(2026, 11, 3, 14, 30), '3 dec. 14:30'],
  ])('words %s', (at, expected) => {
    expect(formatFetchedAt(at, now)).toBe(expected);
  });
});
