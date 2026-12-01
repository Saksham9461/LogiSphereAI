// ==============================================================================
// LogiSphere AI — Geofenced Attendance & Shift Verification Service
// Connects to /api/attendance/status, /api/attendance/clock-in, /api/attendance/clock-out,
// /api/attendance/report, /api/attendance/report/export-pdf
// ==============================================================================

import { apiClient, getApiBaseUrl } from './apiClient';
import { operationalCache } from '../utils/memoryCache';
import type {
  AttendanceStatusResponse,
  AttendanceRecord,
  GroupedAttendanceReportResponse,
} from '../types';

export interface BrowserLocationCoords {
  lat: number;
  lng: number;
  accuracy: number;
}

export function getBrowserCoordinates(): Promise<BrowserLocationCoords> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (geoErr) => {
        if (geoErr.code === 1) {
          reject(
            new Error(
              'Location permission denied. Please enable location permissions in your browser to clock in.'
            )
          );
        } else {
          reject(
            new Error(
              `Unable to acquire GPS position: ${geoErr.message}. Please enable location permissions.`
            )
          );
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  });
}

export const attendanceService = {
  async getStatus(options?: { forceRefresh?: boolean }): Promise<AttendanceStatusResponse> {
    return operationalCache.getOrFetch(
      'attendance:status',
      async () => {
        const response = await apiClient.get('/api/attendance/status');
        const data = response.data?.data || response.data?.serviceResult || response.data || {};

        const rawHistory = Array.isArray(data.history)
          ? data.history
          : Array.isArray(data.records)
          ? data.records
          : [];

        const history: AttendanceRecord[] = rawHistory.map((r: any) => ({
          id: String(r.id || Math.random()),
          userId: r.userId || r.user_id,
          date: r.date ? String(r.date).slice(0, 10) : new Date().toISOString().slice(0, 10),
          clockInTime: r.clockInTime || r.clock_in_time || '08:00 AM',
          clockOutTime: r.clockOutTime || r.clock_out_time || null,
          locationName: r.locationName || r.location_name || 'Depot A Main Perimeter',
          distanceFromOffice: Number(r.distanceFromOffice ?? r.distance_from_office ?? 14),
          status: r.status || (r.clockOutTime ? 'COMPLETED' : 'CLOCKED_IN'),
          latitude: r.latitude ? Number(r.latitude) : undefined,
          longitude: r.longitude ? Number(r.longitude) : undefined,
        }));

        return {
          clockedIn: Boolean(data.clockedIn || data.isClockedIn || data.status === 'CLOCKED_IN'),
          activeRecord: data.activeRecord || data.activeShift || null,
          geofence: data.geofence || {
            latitude: 23.0225,
            longitude: 72.5714,
            geofenceRadius: 500,
            organizationName: 'LogiSphere Fleet Headquarters',
          },
          history,
        };
      },
      { ttlMs: 15000, forceRefresh: options?.forceRefresh }
    );
  },

  async clockIn(payload: {
    latitude: number;
    longitude: number;
    locationName?: string;
    distanceFromOffice?: number;
  }): Promise<any> {
    const response = await apiClient.post('/api/attendance/clock-in', payload);
    operationalCache.invalidate(['attendance:', 'dashboard:']);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('logisphere:attendance-changed', { detail: { clockedIn: true } }));
    }
    return response.data?.data || response.data?.serviceResult || response.data;
  },

  async clockOut(payload: {
    latitude?: number;
    longitude?: number;
    autoClockOut?: boolean;
    clockOutType?: 'MANUAL' | 'AUTOMATIC';
  }): Promise<any> {
    const response = await apiClient.post('/api/attendance/clock-out', payload);
    operationalCache.invalidate(['attendance:', 'dashboard:']);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('logisphere:attendance-changed', { detail: { clockedIn: false } }));
    }
    return response.data?.data || response.data?.serviceResult || response.data;
  },

  async getAttendanceReport(filters?: {
    search?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }): Promise<AttendanceRecord[]> {
    const response = await apiClient.get('/api/attendance/report', {
      params: filters,
    });
    const data = response.data?.data || response.data?.serviceResult || response.data;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.records)) return data.records;
    if (Array.isArray(data?.history)) return data.history;
    return [];
  },

  async getGroupedReport(filters?: {
    search?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }): Promise<GroupedAttendanceReportResponse> {
    const params: Record<string, any> = {};
    if (filters?.search?.trim()) params.search = filters.search.trim();
    if (filters?.status && filters.status !== 'ALL') params.status = filters.status;
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;
    if (filters?.page) params.page = filters.page;
    if (filters?.limit) params.limit = filters.limit;

    const response = await apiClient.get('/api/attendance/report', { params });
    const payload = response.data?.data || response.data?.serviceResult || response.data || {};

    return {
      items: Array.isArray(payload.items) ? payload.items : [],
      metrics: payload.metrics || null,
      total: Number(payload.total || 0),
      page: Number(payload.page || 1),
      totalPages: Number(payload.totalPages || 1),
      isManager: Boolean(payload.isManager),
      userRole: payload.userRole || '',
    };
  },

  async exportReportPdf(filters?: Record<string, any>): Promise<Blob> {
    const response = await apiClient.get('/api/attendance/report/export-pdf', {
      params: filters,
      responseType: 'blob',
    });
    return response.data;
  },

  getExportPdfUrl(filters?: Record<string, any>): string {
    const baseUrl = getApiBaseUrl();
    const token = localStorage.getItem('token') || '';
    const orgId = localStorage.getItem('organizationId') || '';

    const queryParams = new URLSearchParams({
      token,
      ...(orgId ? { organizationId: orgId } : {}),
      ...(filters || {}),
    });

    return `${baseUrl}/api/attendance/report/export-pdf?${queryParams.toString()}`;
  },
};
