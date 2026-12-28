/** Stands in for the service worker's caches: `saved` is what was fetched at `fetchedAt`. */
export function fakeSavedData(saved: Record<string, unknown>, fetchedAt = new Date()): void {
  const entries = new Map(Object.entries(saved));
  vi.stubGlobal('caches', {
    match: (url: string) =>
      Promise.resolve(
        entries.has(url)
          ? new Response(JSON.stringify(entries.get(url)), {
              headers: { Date: fetchedAt.toUTCString() },
            })
          : undefined,
      ),
    keys: () => Promise.resolve(['ngsw:/:1:data:reads:cache']),
    open: () =>
      Promise.resolve({
        keys: () => Promise.resolve([...entries.keys()]),
        delete: (url: string) => Promise.resolve(entries.delete(url)),
      }),
  });
}
