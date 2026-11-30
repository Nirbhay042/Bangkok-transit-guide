/**
 * Public galleries never wait on identity services. Cold/failed lookups use the
 * existing local public name; successful username enrichment is best-effort.
 */
export function createPublicNameCache(
  load: (ids: string[]) => Promise<Map<string, string>>,
  { concurrency = 4, batchSize = 100, maxEntries = 2000, now = Date.now } = {},
) {
  const cache = new Map<string, { name: string | null; expiresAt: number }>();
  const pending = new Set<string>();
  const queue: string[] = [];
  let active = 0;
  let scheduled = false;
  function drain() {
    scheduled = false;
    while (active < concurrency && queue.length) {
      const ids = queue.splice(0, batchSize);
      active++;
      void Promise.resolve().then(() => load(ids)).catch(() => new Map<string, string>()).then((names) => {
        for (const id of ids) {
          const name = names.get(id) ?? null;
          if (cache.size >= maxEntries) cache.delete(cache.keys().next().value!);
          cache.set(id, { name, expiresAt: now() + (name ? 15 * 60_000 : 60_000) });
        }
      }).finally(() => {
        active--;
        for (const id of ids) pending.delete(id);
        drain();
      });
    }
  }
  return (id: string, fallbackName?: string): string => {
    const cached = cache.get(id);
    if ((!cached || cached.expiresAt <= now()) && !pending.has(id) && pending.size < maxEntries) {
      pending.add(id);
      queue.push(id);
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(drain);
      }
    }
    const fallback = fallbackName?.trim().split("@", 1)[0] || "Bangkok traveler";
    return cached && cached.expiresAt > now() && cached.name ? cached.name : fallback;
  };
}
