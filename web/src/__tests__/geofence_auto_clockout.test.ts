import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  geofenceMonitor,
  calculateHaversineMeters,
  GEOFENCE_POLL_INTERVAL_MS,
  CONFIRMATION_DELAY_MS,
} from '../services/geofenceMonitor';
import * as attendanceServiceModule from '../services/attendanceService';
import { attendanceService } from '../services/attendanceService';

describe('LogiSphere AI — Automatic Geofence Exit Monitor', () => {
  beforeEach(() => {
    geofenceMonitor.resetAll();
    vi.restoreAllMocks();
  });

  it('uses 1-minute (60000ms) monitoring interval and accurate Haversine distance', () => {
    expect(GEOFENCE_POLL_INTERVAL_MS).toBe(60_000);
    expect(calculateHaversineMeters(23.0225, 72.5714, 23.0225, 72.5714)).toBe(0);
    expect(calculateHaversineMeters(23.0225, 72.5714, 23.04, 72.5714)).toBeGreaterThan(1500);
  });

  it('ignores coarse GPS inaccuracies and avoids false exit on single GPS spike', async () => {
    const clockOutSpy = vi.spyOn(attendanceService, 'clockOut').mockResolvedValue({ success: true });
    const onExit = vi.fn();

    geofenceMonitor.start({
      shiftKey: 'shift-1',
      geofence: { latitude: 23.0225, longitude: 72.5714, geofenceRadius: 500, organizationName: 'HQ' },
      onExit,
    });

    // Inside geofence -> 0 API calls
    expect(await geofenceMonitor.evaluatePosition({ lat: 23.0226, lng: 72.5715, accuracy: 20 })).toBe('INSIDE');

    // Noisy/inaccurate reading -> ignored
    expect(await geofenceMonitor.evaluatePosition({ lat: 23.05, lng: 72.6, accuracy: 600 })).toBe('IGNORED_INACCURATE');

    // Single outside reading -> pending confirmation (no false clock-out)
    expect(await geofenceMonitor.evaluatePosition({ lat: 23.05, lng: 72.6, accuracy: 25 })).toBe('PENDING_CONFIRMATION');

    // Next reading returns inside -> resets consecutive counter
    expect(await geofenceMonitor.evaluatePosition({ lat: 23.0225, lng: 72.5714, accuracy: 15 })).toBe('INSIDE');

    expect(clockOutSpy).not.toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('auto clocks out once and emits exit event once after 2 consecutive outside readings', async () => {
    const clockOutSpy = vi.spyOn(attendanceService, 'clockOut').mockResolvedValue({ success: true });
    const onExit = vi.fn();

    geofenceMonitor.start({
      shiftKey: 'shift-2',
      geofence: { latitude: 23.0225, longitude: 72.5714, geofenceRadius: 500, organizationName: 'HQ' },
      onExit,
    });

    expect(await geofenceMonitor.evaluatePosition({ lat: 23.05, lng: 72.6, accuracy: 20 })).toBe('PENDING_CONFIRMATION');
    expect(await geofenceMonitor.evaluatePosition({ lat: 23.051, lng: 72.601, accuracy: 20 })).toBe('AUTO_CLOCKED_OUT');

    expect(clockOutSpy).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onExit.mock.calls[0][0].exitTime).toBeTruthy();
    expect(onExit.mock.calls[0][0].distanceMeters).toBeGreaterThan(500);

    // Subsequent start/evaluate for same shift must not trigger duplicate clock-out
    geofenceMonitor.start({
      shiftKey: 'shift-2',
      geofence: { latitude: 23.0225, longitude: 72.5714, geofenceRadius: 500, organizationName: 'HQ' },
      onExit,
    });
    expect(await geofenceMonitor.evaluatePosition({ lat: 23.052, lng: 72.602, accuracy: 20 })).toBe('SKIPPED');
    expect(clockOutSpy).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('runs immediate check on start and confirms outside geofence in 5s instead of 2 minutes', async () => {
    vi.useFakeTimers();
    try {
      const gpsSpy = vi
        .spyOn(attendanceServiceModule, 'getBrowserCoordinates')
        .mockResolvedValue({ lat: 23.05, lng: 72.6, accuracy: 35 });
      const clockOutSpy = vi.spyOn(attendanceService, 'clockOut').mockResolvedValue({ success: true });
      const onExit = vi.fn();

      geofenceMonitor.start({
        shiftKey: 'shift-immediate-outside',
        geofence: { latitude: 23.05279, longitude: 72.61717, geofenceRadius: 200, organizationName: 'Century Industries' },
        onExit,
      });

      // Flush immediate check microtasks -> 1st outside reading (PENDING_CONFIRMATION)
      await vi.advanceTimersByTimeAsync(0);
      expect(gpsSpy).toHaveBeenCalledTimes(1);
      expect(clockOutSpy).not.toHaveBeenCalled();

      // Advance by CONFIRMATION_DELAY_MS (5s) -> 2nd outside reading -> AUTO_CLOCKED_OUT
      await vi.advanceTimersByTimeAsync(CONFIRMATION_DELAY_MS);
      expect(gpsSpy).toHaveBeenCalledTimes(2);
      expect(clockOutSpy).toHaveBeenCalledTimes(1);
      expect(onExit).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
