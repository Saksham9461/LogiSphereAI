import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildWeatherStorageKey,
  getWebCachedWeather,
  saveWebCachedWeather,
  coalesceWebWeatherRequest,
  fetchWeatherWithCache,
  clearWeatherCache,
  WEATHER_FRESH_TTL_MS,
  WEATHER_MAX_STALE_TTL_MS,
  WEATHER_MAX_STORED_ITEMS,
  WEATHER_INDEX_STORAGE_KEY,
} from '../utils/weatherCache';
import { operationalCache } from '../utils/memoryCache';
import { offlineSOSQueue } from '../services/offlineSOSQueue';
import { sosSyncWorker } from '../services/sosSyncWorker';
import { apiClient } from '../services/apiClient';
import { authStore, isJwtExpired } from '../stores/authStore';
import { attendanceService } from '../services/attendanceService';
import { tripService } from '../services/tripService';
import { fleetService } from '../services/fleetService';
import { alertService } from '../services/alertService';
import { dashboardService } from '../services/dashboardService';
import { notificationStore } from '../stores/notificationStore';

function createStorageMock(): Storage {
  let store: Record<string, string> = {};
  return {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = String(v);
    },
    removeItem: (k: string) => {
      delete store[k];
    },
    clear: () => {
      store = {};
    },
    get length() {
      return Object.keys(store).length;
    },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
}

Object.defineProperty(globalThis, 'localStorage', { value: createStorageMock(), writable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: createStorageMock(), writable: true });

function makeJwt(expOffsetSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + expOffsetSeconds }));
  return `${header}.${payload}.sig`;
}

describe('LogiSphere AI — Web Portal Caching & Synchronization', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    operationalCache.clearAll();
    clearWeatherCache();
    offlineSOSQueue.resetMemoryCache();
    notificationStore.clearAll();
    vi.restoreAllMocks();
  });

  it('1. Weather cache hit, miss, fresh TTL (10m), and stale fallback (<=24h)', async () => {
    const key = buildWeatherStorageKey('TRP-1001', 23.02, 72.57);
    expect(getWebCachedWeather(key)).toBeNull();

    // Fresh cache hit skips fetcher
    saveWebCachedWeather(key, { condition: { main: 'Clear' }, temperature: { current: 30 } });
    const fetcher = vi.fn().mockResolvedValue({ condition: { main: 'Rain' } });
    const hit = await fetchWeatherWithCache({ tripId: 'TRP-1001', lat: 23.02, lon: 72.57, fetcher });
    expect(fetcher).not.toHaveBeenCalled();
    expect(hit.condition.main).toBe('Clear');

    // Stale (>10m, <=24h) falls back to cache when network fails
    const staleEntry = {
      data: { condition: { main: 'Haze' }, temperature: { current: 29 } },
      cachedAt: Date.now() - (WEATHER_FRESH_TTL_MS + 60_000),
      isOffline: false,
    };
    localStorage.setItem(key, JSON.stringify(staleEntry));
    const failingFetcher = vi.fn().mockRejectedValue(new Error('Network offline'));
    const fallback = await fetchWeatherWithCache({
      tripId: 'TRP-1001',
      lat: 23.02,
      lon: 72.57,
      fetcher: failingFetcher,
    });
    expect(failingFetcher).toHaveBeenCalledTimes(1);
    expect(fallback.isStale).toBe(true);
    expect(fallback.condition.main).toBe('Haze');

    // Expired (>24h) is purged
    localStorage.setItem(
      key,
      JSON.stringify({
        data: { condition: { main: 'Old' } },
        cachedAt: Date.now() - (WEATHER_MAX_STALE_TTL_MS + 1000),
      })
    );
    expect(getWebCachedWeather(key)).toBeNull();
  });

  it('2. Weather manual refresh bypasses fresh cache', async () => {
    const key = buildWeatherStorageKey('TRP-2002');
    saveWebCachedWeather(key, { condition: { main: 'Clear' } });

    const fetcher = vi.fn().mockResolvedValue({ condition: { main: 'Clouds' } });
    const fresh = await fetchWeatherWithCache({
      tripId: 'TRP-2002',
      forceRefresh: true,
      fetcher,
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fresh.condition.main).toBe('Clouds');
  });

  it('3. Weather LRU eviction caps stored entries at 30', () => {
    for (let i = 1; i <= WEATHER_MAX_STORED_ITEMS + 5; i++) {
      const k = buildWeatherStorageKey(`TRP-${i}`);
      saveWebCachedWeather(k, { temp: i });
    }
    const index = JSON.parse(localStorage.getItem(WEATHER_INDEX_STORAGE_KEY) || '[]');
    expect(index.length).toBe(WEATHER_MAX_STORED_ITEMS);
    expect(localStorage.getItem(buildWeatherStorageKey('TRP-1'))).toBeNull();
    expect(localStorage.getItem(buildWeatherStorageKey(`TRP-${WEATHER_MAX_STORED_ITEMS + 5}`))).not.toBeNull();
  });

  it('4. Concurrent weather requests are deduplicated via in-flight Map', async () => {
    let calls = 0;
    const fetcher = () =>
      new Promise((resolve) => {
        calls += 1;
        setTimeout(() => resolve({ ok: true }), 10);
      });

    const [a, b] = await Promise.all([
      coalesceWebWeatherRequest('k1', fetcher),
      coalesceWebWeatherRequest('k1', fetcher),
    ]);
    expect(calls).toBe(1);
    expect(a).toEqual(b);
  });

  it('5. Attendance concurrent getStatus requests are deduplicated and invalidated on clockIn', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { clockedIn: false, history: [] },
    } as any);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { success: true },
    } as any);

    await Promise.all([attendanceService.getStatus(), attendanceService.getStatus()]);
    expect(getSpy).toHaveBeenCalledTimes(1);

    await attendanceService.clockIn({ latitude: 23.02, longitude: 72.57 });
    expect(postSpy).toHaveBeenCalledTimes(1);

    await attendanceService.getStatus();
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('6. Auth Remember Me, JWT expiration, logout, and account switch cleanup', async () => {
    expect(isJwtExpired(makeJwt(3600))).toBe(false);
    expect(isJwtExpired(makeJwt(-60))).toBe(true);

    const validToken = makeJwt(3600);
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        token: validToken,
        user: { id: 'u1', email: 'driver1@test.com', name: 'Driver 1', role: 'ROLE_DRIVER', organizationId: 'org-1' },
      },
    } as any);

    // rememberMe = false -> stored in sessionStorage only
    await authStore.login('driver1@test.com', 'Password@1', 'ROLE_DRIVER', false);
    expect(sessionStorage.getItem('token')).toBe(validToken);
    expect(localStorage.getItem('token')).toBeNull();

    // Seed operational cache and notification
    operationalCache.set('dashboard:summary', { activeVehicles: 5 });
    notificationStore.pushNotification({ type: 'INFO', title: 'Test', message: 'Hello' });

    await authStore.logout();
    expect(sessionStorage.getItem('token')).toBeNull();
    expect(operationalCache.get('dashboard:summary')).toBeNull();
    expect(notificationStore.getState().notifications.length).toBe(0);
  });

  it('7. Offline SOS queue scopes to driverId and dequeues only after backend confirmation', async () => {
    offlineSOSQueue.enqueue({
      clientRequestId: 'sos-req-1',
      driverId: 'driver-A',
      payload: {
        clientRequestId: 'sos-req-1',
        latitude: 23.0,
        longitude: 72.5,
        accuracy: 10,
        capturedAt: new Date().toISOString(),
        locationStatus: 'PRECISE',
        createdAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
      retryCount: 0,
      status: 'PENDING_SYNC',
    });

    // Deduplicates same clientRequestId
    offlineSOSQueue.enqueue({
      clientRequestId: 'sos-req-1',
      driverId: 'driver-A',
      payload: {
        clientRequestId: 'sos-req-1',
        latitude: 23.0,
        longitude: 72.5,
        accuracy: 10,
        capturedAt: new Date().toISOString(),
        locationStatus: 'PRECISE',
        createdAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
      retryCount: 0,
      status: 'PENDING_SYNC',
    });

    expect(offlineSOSQueue.getDriverQueue('driver-A').length).toBe(1);
    expect(offlineSOSQueue.getDriverQueue('driver-B').length).toBe(0);

    // Sync worker removes item only when backend confirms
    vi.spyOn(authStore, 'getState').mockReturnValue({
      authStatus: 'authenticated',
      isAuthenticated: true,
      loading: false,
      user: { id: 'driver-A', userId: 'driver-A', email: 'a@test.com', name: 'A', role: 'ROLE_DRIVER' },
      token: 'tok',
      error: null,
    });
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { success: true } } as any);

    await sosSyncWorker.syncPendingSOS('test');
    expect(offlineSOSQueue.getDriverQueue('driver-A').length).toBe(0);
  });

  it('8. Targeted cache invalidation on trip & vehicle mutations', async () => {
    operationalCache.set('dashboard:summary', { activeTrips: 2 });
    operationalCache.set('trips:list', []);
    operationalCache.set('vehicles:list', []);
    operationalCache.set('carbon:overview:', { co2: 10 });

    vi.spyOn(apiClient, 'put').mockResolvedValueOnce({ data: { success: true } } as any);
    await tripService.updateTripStatus('TRP-1', 'ACCEPTED');

    expect(operationalCache.get('trips:list')).toBeNull();
    expect(operationalCache.get('dashboard:summary')).toBeNull();
    expect(operationalCache.get('vehicles:list')).toBeNull();
    expect(operationalCache.get('carbon:overview:')).not.toBeNull();

    operationalCache.set('dashboard:summary', { activeVehicles: 4 });
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { vehicleID: 'V1' } } as any);
    await fleetService.registerVehicle({
      name: 'Truck 1',
      registrationNumber: 'GJ01AA1111',
      type: 'Truck',
      maxLoadCapacity: 5000,
    });
    expect(operationalCache.get('dashboard:summary')).toBeNull();
  });

  it('9. In-flight cache race protection prevents stale writes after clearAll() and invalidate()', async () => {
    let resolveUserA!: (val: any) => void;
    const userAFetch = operationalCache.getOrFetch(
      'dashboard:summary',
      () => new Promise((res) => { resolveUserA = res; })
    );

    // Logout / clearAll() while User A request is still in flight
    operationalCache.clearAll();
    resolveUserA({ activeVehicles: 99 });
    const resolvedA = await userAFetch;
    expect(resolvedA).toEqual({ activeVehicles: 99 });
    // Must NOT repopulate cache after clearAll()
    expect(operationalCache.get('dashboard:summary')).toBeNull();

    // Unrelated entry + prefix invalidation during in-flight
    operationalCache.set('carbon:overview', { co2: 120 });
    let resolveTrips!: (val: any) => void;
    const tripsFetch = operationalCache.getOrFetch(
      'trips:list',
      () => new Promise((res) => { resolveTrips = res; })
    );

    operationalCache.invalidate(['trips:']);
    resolveTrips([{ id: 'OLD-TRIP' }]);
    await tripsFetch;
    expect(operationalCache.get('trips:list')).toBeNull();
    expect(operationalCache.get('carbon:overview')).toEqual({ co2: 120 });

    // New request after invalidation populates cache normally
    const freshTrips = await operationalCache.getOrFetch('trips:list', async () => [{ id: 'NEW-TRIP' }]);
    expect(freshTrips).toEqual([{ id: 'NEW-TRIP' }]);
    expect(operationalCache.get('trips:list')).toEqual([{ id: 'NEW-TRIP' }]);
  });

  it('10. Offline SOS queues only transient failures (offline, network, 5xx) and rejects 4xx', async () => {
    vi.spyOn(authStore, 'getState').mockReturnValue({
      authStatus: 'authenticated',
      isAuthenticated: true,
      loading: false,
      user: { id: 'driver-1', userId: 'driver-1', email: 'd@test.com', name: 'D', role: 'ROLE_DRIVER' },
      token: 'tok',
      error: null,
    });

    // 400 / 401 / 403 must NOT be queued
    for (const status of [400, 401, 403]) {
      const err: any = new Error(`HTTP ${status}`);
      err.status = status;
      err.response = { status };
      vi.spyOn(apiClient, 'post').mockRejectedValueOnce(err);
      await expect(alertService.triggerSos({ latitude: 23.0, longitude: 72.5 })).rejects.toThrow(`HTTP ${status}`);
      expect(offlineSOSQueue.getDriverQueue('driver-1').length).toBe(0);
    }

    // 500 server error -> queued
    const err500: any = new Error('Internal Server Error');
    err500.status = 500;
    err500.response = { status: 500 };
    vi.spyOn(apiClient, 'post').mockRejectedValueOnce(err500);
    const res500 = await alertService.triggerSos({ latitude: 23.0, longitude: 72.5 });
    expect(res500.queued).toBe(true);
    expect(offlineSOSQueue.getDriverQueue('driver-1').length).toBe(1);

    // Network failure (no response) -> queued
    vi.spyOn(apiClient, 'post').mockRejectedValueOnce(new Error('Network Error'));
    const resNet = await alertService.triggerSos({ latitude: 23.1, longitude: 72.6 });
    expect(resNet.queued).toBe(true);
    expect(offlineSOSQueue.getDriverQueue('driver-1').length).toBe(2);

    // Successful request -> not queued
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { success: true, alert: { id: 'A1' } } } as any);
    const resOk = await alertService.triggerSos({ latitude: 23.2, longitude: 72.7 });
    expect(resOk.queued).toBeUndefined();
    expect(offlineSOSQueue.getDriverQueue('driver-1').length).toBe(2);
  });

  it('11. Manual refresh ({ forceRefresh: true }) bypasses memory cache and updates cached data', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { activeVehicles: 3 } } as any)
      .mockResolvedValueOnce({ data: { activeVehicles: 7 } } as any);

    const first = await dashboardService.getSummary();
    expect((first as any).activeVehicles).toBe(3);
    expect(getSpy).toHaveBeenCalledTimes(1);

    // Normal call hits cache
    const cached = await dashboardService.getSummary();
    expect((cached as any).activeVehicles).toBe(3);
    expect(getSpy).toHaveBeenCalledTimes(1);

    // Manual refresh bypasses cache and replaces cached entry
    const refreshed = await dashboardService.getSummary({ forceRefresh: true });
    expect((refreshed as any).activeVehicles).toBe(7);
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect((operationalCache.get('dashboard:summary') as any).activeVehicles).toBe(7);
  });
});
