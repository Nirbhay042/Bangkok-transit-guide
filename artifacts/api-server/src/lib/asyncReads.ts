/** A short-lived reporting snapshot, never an authorization source. */
export function createSnapshot<T>(load: () => Promise<T>, ttlMs: number, now = Date.now) {
  let cached: { value: T; expiresAt: number } | undefined;
  let pending: Promise<T> | undefined;
  let generation = 0;
  return {
    invalidate() {
      generation += 1;
      cached = undefined;
      pending = undefined;
    },
    get(): Promise<T> {
      if (cached && now() < cached.expiresAt) return Promise.resolve(cached.value);
      if (pending) return pending;
      const version = generation;
      const request = Promise.resolve().then(load).then((value) => {
        if (version === generation) cached = { value, expiresAt: now() + ttlMs };
        return value;
      }).finally(() => {
        if (pending === request) pending = undefined;
      });
      pending = request;
      return request;
    },
  };
}

/** Offset pages are independent; keep ordering without unbounded fan-out. */
export async function mapConcurrent<T, R>(
  items: readonly T[],
  concurrency: number,
  load: (item: T) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error("Invalid concurrency");
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!failed && next < items.length) {
      const index = next++;
      try {
        results[index] = await load(items[index]);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }));
  return results;
}

export async function withRateLimitRetry<T>(
  load: () => Promise<T>,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await load();
    } catch (error) {
      const status = (error as { status?: number; statusCode?: number })?.status
        ?? (error as { statusCode?: number })?.statusCode;
      if (status !== 429 || attempt >= 2) throw error;
      const retryAfter = Number((error as { retryAfter?: number }).retryAfter);
      await sleep(Math.min(30_000, Math.max(1000 * 2 ** attempt, Number.isFinite(retryAfter) ? retryAfter * 1000 : 0)));
    }
  }
}
