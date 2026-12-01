// ==============================================================================
// LogiSphere AI — Automatic Geofence Exit Monitor (Web)
// Monitors browser GPS every 1 minute while clocked in, evaluates distance
// client-side using Haversine, filters GPS jitter/inaccuracies, and triggers
// automatic clock-out once per exit event.
// ==============================================================================

import { attendanceService, getBrowserCoordinates } from './attendanceService';

export const GEOFENCE_POLL_INTERVAL_MS = 60 * 1000; // 1 minute
export const CONFIRMATION_DELAY_MS = 5 * 1000; // 5s confirmation check to avoid 2-minute delay when already outside
export const MAX_ACCEPTABLE_GPS_ACCURACY_M = 250; // Ignore coarse/noisy fixes > 250m

export interface GeofenceConfig {
  latitude: number;
  longitude: number;
  geofenceRadius: number;
  organizationName?: string;
}

export interface GeofenceExitEvent {
  exitTime: string;
  exitIso: string;
  distanceMeters: number;
  geofenceRadius: number;
  organizationName: string;
}

export function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLambda = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

class GeofenceMonitorService {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private confirmationTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private geofence: GeofenceConfig | null = null;
  private shiftKey: string | null = null;
  private consecutiveOutsideCount = 0;
  private autoClockOutInFlight = false;
  private exitedShiftKeys = new Set<string>();
  private onExitCallback: ((event: GeofenceExitEvent) => void) | null = null;

  public start(options: {
    shiftKey: string;
    geofence: GeofenceConfig;
    onExit: (event: GeofenceExitEvent) => void;
  }): void {
    const { shiftKey, geofence, onExit } = options;
    if (!geofence || !geofence.latitude || !geofence.longitude) return;
    if (this.exitedShiftKeys.has(shiftKey)) return;

    const isSameShift = this.intervalId !== null && this.shiftKey === shiftKey;
    this.geofence = geofence;
    this.onExitCallback = onExit;

    if (isSameShift) return;

    this.stop();
    this.shiftKey = shiftKey;
    this.consecutiveOutsideCount = 0;
    this.autoClockOutInFlight = false;

    this.intervalId = setInterval(() => {
      void this.checkCurrentPosition();
    }, GEOFENCE_POLL_INTERVAL_MS);

    // Run an immediate check on start so an already-outside shift is detected without waiting 60s
    void this.checkCurrentPosition();
  }

  public stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.confirmationTimeoutId) {
      clearTimeout(this.confirmationTimeoutId);
      this.confirmationTimeoutId = null;
    }
    this.shiftKey = null;
    this.consecutiveOutsideCount = 0;
    this.autoClockOutInFlight = false;
  }

  public resetAll(): void {
    this.stop();
    this.exitedShiftKeys.clear();
    this.geofence = null;
    this.onExitCallback = null;
  }

  public async checkCurrentPosition(): Promise<void> {
    if (!this.geofence || !this.shiftKey) return;
    if (this.autoClockOutInFlight || this.exitedShiftKeys.has(this.shiftKey)) return;

    try {
      const coords = await getBrowserCoordinates();
      await this.evaluatePosition(coords);
    } catch {
      // Temporary signal loss / timeout / permission change: skip tick without false clock-out
    }
  }

  /**
   * Evaluates a GPS reading client-side against the assigned geofence.
   * Requires 2 consecutive accurate outside-geofence readings to prevent false positives.
   */
  public async evaluatePosition(coords: {
    lat: number;
    lng: number;
    accuracy?: number;
  }): Promise<'INSIDE' | 'IGNORED_INACCURATE' | 'PENDING_CONFIRMATION' | 'AUTO_CLOCKED_OUT' | 'SKIPPED'> {
    if (!this.geofence || !this.shiftKey) return 'SKIPPED';
    if (this.autoClockOutInFlight || this.exitedShiftKeys.has(this.shiftKey)) return 'SKIPPED';

    const radius = this.geofence.geofenceRadius || 500;
    const accuracyThreshold = Math.max(MAX_ACCEPTABLE_GPS_ACCURACY_M, Math.round(radius * 0.6));

    // Filter out coarse / inaccurate GPS fixes
    if (typeof coords.accuracy === 'number' && coords.accuracy > accuracyThreshold) {
      return 'IGNORED_INACCURATE';
    }

    const distanceMeters = calculateHaversineMeters(
      coords.lat,
      coords.lng,
      this.geofence.latitude,
      this.geofence.longitude
    );

    if (distanceMeters <= radius) {
      this.consecutiveOutsideCount = 0;
      if (this.confirmationTimeoutId) {
        clearTimeout(this.confirmationTimeoutId);
        this.confirmationTimeoutId = null;
      }
      return 'INSIDE';
    }

    // Require 2 consecutive outside readings to avoid false exit warnings from GPS jitter
    this.consecutiveOutsideCount += 1;
    if (this.consecutiveOutsideCount < 2) {
      if (this.intervalId !== null && this.confirmationTimeoutId === null) {
        this.confirmationTimeoutId = setTimeout(() => {
          this.confirmationTimeoutId = null;
          void this.checkCurrentPosition();
        }, CONFIRMATION_DELAY_MS);
      }
      return 'PENDING_CONFIRMATION';
    }

    // Confirmed exit: lock and trigger automatic clock-out once
    const activeShiftKey = this.shiftKey;
    this.autoClockOutInFlight = true;
    this.exitedShiftKeys.add(activeShiftKey);

    const now = new Date();
    const exitTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const exitIso = now.toISOString();
    const organizationName = this.geofence.organizationName || 'Assigned Geofence';

    try {
      await attendanceService.clockOut({
        latitude: coords.lat,
        longitude: coords.lng,
        autoClockOut: true,
        clockOutType: 'AUTOMATIC',
      });

      this.onExitCallback?.({
        exitTime,
        exitIso,
        distanceMeters,
        geofenceRadius: radius,
        organizationName,
      });
      this.stop();
      return 'AUTO_CLOCKED_OUT';
    } catch (err) {
      // Allow retry on next tick only if clockOut network call failed
      this.exitedShiftKeys.delete(activeShiftKey);
      this.autoClockOutInFlight = false;
      throw err;
    }
  }
}

export const geofenceMonitor = new GeofenceMonitorService();
