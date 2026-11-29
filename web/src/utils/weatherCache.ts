// ==============================================================================
// LogiSphere AI — Web Destination Weather Cache
// Symmetrical with App/src/utils/weatherCache.ts:
// - Fresh TTL: 10 minutes
// - Max Stale TTL: 24 hours
// - Bounded LRU capacity: 30 entries (@logisphere_weather_index_v1)
// - In-flight request deduplication via Map<string, Promise<any>>
// ==============================================================================

export interface WebCachedWeather {
  data: any;
  cachedAt: number;
  isOffline?: boolean;
}

export const WEATHER_FRESH_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const WEATHER_MAX_STALE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const WEATHER_MAX_STORED_ITEMS = 30;
export const WEATHER_INDEX_STORAGE_KEY = '@logisphere_weather_index_v1';

const inFlightWeatherRequests = new Map<string, Promise<any>>();

function normalizeCoord(coord: number): string {
  return (Math.round(coord * 100) / 100).toFixed(2);
}

export function buildWeatherStorageKey(
  tripId?: string | null,
  lat?: number | null,
  lon?: number | null
): string {
  if (tripId) {
    const cleanId = String(tripId).trim().replace(/^#/, '');
    return `@logisphere_weather_trip_${cleanId}`;
  }
  if (lat !== undefined && lat !== null && lon !== undefined && lon !== null) {
    return `@logisphere_weather_coord_${normalizeCoord(lat)}_${normalizeCoord(lon)}`;
  }
  return '@logisphere_weather_default';
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage as Storage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function getWebCachedWeather(
  storageKey: string
): { cached: WebCachedWeather; isFresh: boolean } | null {
  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;

    const parsed: WebCachedWeather = JSON.parse(raw);
    if (!parsed || !parsed.data || typeof parsed.cachedAt !== 'number') {
      return null;
    }

    const age = Date.now() - parsed.cachedAt;
    const isFresh = age <= WEATHER_FRESH_TTL_MS;
    const isUsable = age <= WEATHER_MAX_STALE_TTL_MS;

    if (!isUsable) {
      storage.removeItem(storageKey);
      return null;
    }

    return {
      cached: {
        ...parsed,
        isOffline: !isFresh,
      },
      isFresh,
    };
  } catch {
    return null;
  }
}

function updateWeatherStorageIndex(newKey: string): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    const rawIndex = storage.getItem(WEATHER_INDEX_STORAGE_KEY);
    let index: string[] = rawIndex ? JSON.parse(rawIndex) : [];
    if (!Array.isArray(index)) index = [];

    index = [newKey, ...index.filter((k) => k !== newKey)];

    if (index.length > WEATHER_MAX_STORED_ITEMS) {
      const keysToEvict = index.slice(WEATHER_MAX_STORED_ITEMS);
      index = index.slice(0, WEATHER_MAX_STORED_ITEMS);
      for (const k of keysToEvict) {
        try {
          storage.removeItem(k);
        } catch {
          // ignore
        }
      }
    }

    storage.setItem(WEATHER_INDEX_STORAGE_KEY, JSON.stringify(index));
  } catch {
    // Non-blocking index management
  }
}

export function saveWebCachedWeather(storageKey: string, weatherData: any): void {
  if (!weatherData) return;
  const storage = getStorage();
  if (!storage) return;

  try {
    const entry: WebCachedWeather = {
      data: weatherData,
      cachedAt: Date.now(),
      isOffline: false,
    };
    storage.setItem(storageKey, JSON.stringify(entry));
    updateWeatherStorageIndex(storageKey);
  } catch {
    // Ignore storage quota errors
  }
}

export function coalesceWebWeatherRequest<T>(
  key: string,
  fetcher: () => Promise<T>
): Promise<T> {
  const existing = inFlightWeatherRequests.get(key);
  if (existing) {
    return existing;
  }

  const promise = fetcher().finally(() => {
    inFlightWeatherRequests.delete(key);
  });

  inFlightWeatherRequests.set(key, promise);
  return promise;
}

export async function fetchWeatherWithCache<T>(options: {
  tripId?: string | null;
  lat?: number | null;
  lon?: number | null;
  forceRefresh?: boolean;
  fetcher: () => Promise<T>;
}): Promise<T> {
  const { tripId, lat, lon, forceRefresh = false, fetcher } = options;
  const storageKey = buildWeatherStorageKey(tripId, lat, lon);

  if (!forceRefresh) {
    const cachedResult = getWebCachedWeather(storageKey);
    if (cachedResult && cachedResult.isFresh && cachedResult.cached.data) {
      return cachedResult.cached.data as T;
    }
  }

  try {
    const freshData = await coalesceWebWeatherRequest(storageKey, fetcher);
    if (freshData) {
      saveWebCachedWeather(storageKey, freshData);
    }
    return freshData;
  } catch (err) {
    const staleFallback = getWebCachedWeather(storageKey);
    if (staleFallback && staleFallback.cached.data) {
      return {
        ...(staleFallback.cached.data as any),
        isCached: true,
        isStale: true,
        dataSource: 'cache_fallback',
      } as T;
    }
    throw err;
  }
}

export function clearWeatherCache(): void {
  inFlightWeatherRequests.clear();
  const storage = getStorage();
  if (!storage) return;
  try {
    const rawIndex = storage.getItem(WEATHER_INDEX_STORAGE_KEY);
    const index: string[] = rawIndex ? JSON.parse(rawIndex) : [];
    if (Array.isArray(index)) {
      for (const k of index) {
        storage.removeItem(k);
      }
    }
    storage.removeItem(WEATHER_INDEX_STORAGE_KEY);
  } catch {
    // ignore
  }
}
