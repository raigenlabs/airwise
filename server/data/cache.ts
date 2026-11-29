/** Bounded in-memory TTL cache for geocoding and air quality responses. */

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

/** In-memory LRU-insertion bounded cache with per-entry expiration. */
export class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  public constructor(ttlMs: number, maxEntries: number, now: () => number = Date.now) {
    this.ttlMs = Math.max(1, ttlMs);
    this.maxEntries = Math.max(1, maxEntries);
    this.now = now;
  }

  /** Retrieve a cached entry if present and unexpired. */
  public get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }
    if (this.now() >= entry.expiresAtMs) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /** Store a value under key, evicting the oldest entry if capacity is reached. */
  public set(key: string, value: T): void {
    if (!this.store.has(key) && this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAtMs: this.now() + this.ttlMs });
  }

  /** Return current number of stored cache entries. */
  public size(): number {
    return this.store.size;
  }
}
