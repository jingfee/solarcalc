const TIME = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short' });

/** `idag 07:05`, `igår 23:59` or `3 dec. 14:30`. */
export function formatFetchedAt(at: Date, now: Date): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day =
    at.toDateString() === now.toDateString()
      ? 'idag'
      : at.toDateString() === yesterday.toDateString()
        ? 'igår'
        : DAY.format(at);
  return `${day} ${TIME.format(at)}`;
}
