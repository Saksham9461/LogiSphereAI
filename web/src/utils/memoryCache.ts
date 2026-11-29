// ==============================================================================
// LogiSphere AI — Operational In-Memory Cache & Request Deduplication
// Lightweight, session-scoped in-memory cache (no localStorage for sensitive data)
// ==============================================================================

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

const DEFAULT_TTL_MS = 30 * 1000; // 30 seconds for fast screen switches

class OperationalMemoryCache {
  private entries = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, Promise<any>>();
  private globalGeneration = 0;
  private keyGenerations = new Map<string, number>();

  private getKeyGeneration(key: string): number {
    return this.keyGenerations.get(key) ?? 0;
  }

  private bumpKeyGeneration(key: string): void {
    this.keyGenerations.set(key, this.getKeyGeneration(key) + 1);
  }

  public get<T>(key: string, ttlMs: number = DEFAULT_TTL_MS): T | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (Date.now() - entry.cachedAt > ttlMs) {
      this.entries.delete(key);
      return null;
    }
    return entry.data as T;
  }

  public set<T>(key: string, data: T): void {
    this.entries.set(key, {
      data,
      cachedAt: Date.now(),
    });
  }

  public coalesce<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = fetcher().finally(() => {
      if (this.inFlight.get(key) === promise) {
        this.inFlight.delete(key);
      }
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  public async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options?: { ttlMs?: number; forceRefresh?: boolean }
  ): Promise<T> {
    const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
    const forceRefresh = options?.forceRefresh ?? false;

    if (!forceRefresh) {
      const cached = this.get<T>(key, ttlMs);
      if (cached !== null) {
        return cached;
      }
    }

    const startGlobalGen = this.globalGeneration;
    const startKeyGen = this.getKeyGeneration(key);

    return this.coalesce(key, async () => {
      const fresh = await fetcher();
      if (
        this.globalGeneration === startGlobalGen &&
        this.getKeyGeneration(key) === startKeyGen
      ) {
        this.set(key, fresh);
      }
      return fresh;
    });
  }

  public invalidate(prefixes: string | string[]): void {
    const list = Array.isArray(prefixes) ? prefixes : [prefixes];
    const affectedKeys = new Set<string>();

    for (const key of this.entries.keys()) {
      if (list.some((p) => key.startsWith(p))) {
        affectedKeys.add(key);
      }
    }
    for (const key of this.inFlight.keys()) {
      if (list.some((p) => key.startsWith(p))) {
        affectedKeys.add(key);
      }
    }

    for (const key of affectedKeys) {
      this.entries.delete(key);
      this.inFlight.delete(key);
      this.bumpKeyGeneration(key);
    }
  }

  public clearAll(): void {
    this.globalGeneration += 1;
    this.entries.clear();
    this.inFlight.clear();
    this.keyGenerations.clear();
  }
}

export const operationalCache = new OperationalMemoryCache();
