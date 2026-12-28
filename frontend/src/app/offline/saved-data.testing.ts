/** Stands in for the service worker's caches: `saved` is what was fetched at `fetchedAt`. */
export function fakeSavedData(saved: Record<string, unknown>, fetchedAt = new Date()): void {
  const names = new Set(['ngsw:/:1:data:reads:cache']);
  vi.stubGlobal('caches', {
    match: (url: string) =>
      Promise.resolve(
        names.size > 0 && url in saved
          ? new Response(JSON.stringify(saved[url]), {
              headers: { Date: fetchedAt.toUTCString() },
            })
          : undefined,
      ),
    keys: () => Promise.resolve([...names]),
    delete: (name: string) => Promise.resolve(names.delete(name)),
  });
}
