// ==============================================================================
// LogiSphere AI — Emergency SOS & Fleet Alerts Service
// Connects to /api/alerts, /api/sos, and /ws/alerts WebSocket stream
// ==============================================================================

import { apiClient, getWsBaseUrl } from './apiClient';
import { operationalCache } from '../utils/memoryCache';
import { offlineSOSQueue } from './offlineSOSQueue';
import { authStore } from '../stores/authStore';
import type { EmergencyAlert } from '../types';

export interface AlertWsCallbacks {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onAlertCreated?: (alert: EmergencyAlert) => void;
  onAlertAcknowledged?: (alert: EmergencyAlert) => void;
  onAlertResolved?: (alert: EmergencyAlert) => void;
  onAlertEvent?: (alert: EmergencyAlert) => void;
}

// Global shared WebSocket manager to prevent duplicate connections or premature StrictMode unmount closures
let sharedAlertWs: WebSocket | null = null;
const alertSubscribers = new Set<AlertWsCallbacks>();
let alertReconnectTimer: any = null;

function ensureAlertsWsConnection() {
  if (typeof window === 'undefined') return;
  if (alertSubscribers.size === 0) return;
  if (sharedAlertWs && (sharedAlertWs.readyState === WebSocket.OPEN || sharedAlertWs.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const token = localStorage.getItem('token') || sessionStorage.getItem('token') || '';
  const wsUrl = `${getWsBaseUrl()}/ws/alerts?token=${encodeURIComponent(token)}`;

  try {
    const ws = new WebSocket(wsUrl);
    sharedAlertWs = ws;

    ws.onopen = () => {
      alertSubscribers.forEach((cb) => {
        try {
          cb.onConnected?.();
        } catch {
          // ignore callback error
        }
      });
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const type = payload.type || payload.event;
        const data = payload.data || payload.payload;

        if (data) {
          alertSubscribers.forEach((cb) => {
            try {
              cb.onAlertEvent?.(data);

              // Handle alert creation events (backend emits 'alert:emergency_created')
              if (
                type === 'alert:emergency_created' ||
                type === 'alerts:sos_broadcast' ||
                type === 'alert:created' ||
                type === 'alert:sos'
              ) {
                cb.onAlertCreated?.(data);
              } else if (
                type === 'alert:emergency_updated' ||
                type === 'alert:updated' ||
                type === 'alert:acknowledged' ||
                type === 'alert:resolved'
              ) {
                if (data?.status === 'RESOLVED' || type === 'alert:resolved') {
                  cb.onAlertResolved?.(data);
                } else if (data?.status === 'ACKNOWLEDGED' || type === 'alert:acknowledged') {
                  cb.onAlertAcknowledged?.(data);
                } else {
                  cb.onAlertEvent?.(data);
                }
              }
            } catch {
              // ignore callback error
            }
          });
        }
      } catch {
        // silent parse error
      }
    };

    ws.onerror = () => {
      // Intentionally silent: prevent console noise
    };

    ws.onclose = () => {
      if (sharedAlertWs === ws) {
        sharedAlertWs = null;
      }
      alertSubscribers.forEach((cb) => {
        try {
          cb.onDisconnected?.();
        } catch {
          // ignore callback error
        }
      });

      if (alertSubscribers.size > 0 && !alertReconnectTimer) {
        alertReconnectTimer = setTimeout(() => {
          alertReconnectTimer = null;
          ensureAlertsWsConnection();
        }, 5000);
      }
    };
  } catch {
    // Intentionally silent
  }
}

export const alertService = {
  async getAlerts(params?: {
    status?: string;
    driverId?: string;
    limit?: number;
    offset?: number;
    forceRefresh?: boolean;
  }): Promise<EmergencyAlert[]> {
    const key = `alerts:list:${params?.status || 'ALL'}:${params?.driverId || ''}:${params?.limit || ''}:${params?.offset || ''}`;
    return operationalCache.getOrFetch(
      key,
      async () => {
        const { forceRefresh: _fr, ...apiParams } = params || {};
        const response = await apiClient.get('/api/alerts', { params: apiParams });
        const data = response.data;
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data?.serviceResult)
          ? data.serviceResult
          : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.alerts)
          ? data.alerts
          : [];

        return rawList.map((a: any) => ({
          id: String(a.id || a.alertID || a.alert_id || ''),
          driverId: String(a.driverId || a.driver_id || a.driverID || ''),
          driverName: a.driverName || a.driver_name || a.driver?.name || 'Driver',
          tripId: a.tripId || a.trip_id || null,
          vehicleId: a.vehicleId || a.vehicle_id || null,
          latitude: a.latitude !== undefined && a.latitude !== null ? Number(a.latitude) : null,
          longitude: a.longitude !== undefined && a.longitude !== null ? Number(a.longitude) : null,
          locationStatus: a.locationStatus || a.location_status || 'PRECISE',
          message: a.message || 'Emergency distress signal triggered',
          status: (a.status || 'ACTIVE').toUpperCase(),
          acknowledgedByName: a.acknowledgedByName || a.acknowledged_by_name || null,
          acknowledgedAt: a.acknowledgedAt || a.acknowledged_at || null,
          resolvedByName: a.resolvedByName || a.resolved_by_name || null,
          resolvedAt: a.resolvedAt || a.resolved_at || null,
          resolutionNote: a.resolutionNote || a.resolution_note || null,
          createdAt: a.createdAt || a.created_at || new Date().toISOString(),
          updatedAt: a.updatedAt || a.updated_at || new Date().toISOString(),
        }));
      },
      { ttlMs: 10000, forceRefresh: params?.forceRefresh }
    );
  },

  async getActiveCount(options?: { forceRefresh?: boolean }): Promise<number> {
    return operationalCache.getOrFetch(
      'alerts:activeCount',
      async () => {
        const response = await apiClient.get('/api/alerts/count');
        return Number(response.data?.count ?? response.data?.activeCount ?? 0);
      },
      { ttlMs: 10000, forceRefresh: options?.forceRefresh }
    );
  },

  async acknowledgeAlert(id: string): Promise<any> {
    const cleanId = encodeURIComponent(String(id || '').trim().replace(/^#/, ''));
    const response = await apiClient.post(`/api/alerts/${cleanId}/acknowledge`);
    operationalCache.invalidate(['alerts:']);
    return response.data;
  },

  async resolveAlert(id: string, note?: string): Promise<any> {
    const cleanId = encodeURIComponent(String(id || '').trim().replace(/^#/, ''));
    const response = await apiClient.post(`/api/alerts/${cleanId}/resolve`, {
      note: note || 'Resolved by fleet operations dispatcher',
    });
    operationalCache.invalidate(['alerts:']);
    return response.data;
  },

  async triggerSos(payload: {
    latitude?: number | null;
    longitude?: number | null;
    message?: string;
    tripId?: string | null;
    vehicleId?: string | null;
  }): Promise<any> {
    const clientRequestId = `sos-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const body = {
      clientRequestId,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      message: payload.message || 'Emergency assistance requested via operations console',
      tripId: payload.tripId ?? null,
      vehicleId: payload.vehicleId ?? null,
    };

    try {
      const response = await apiClient.post('/api/sos/trigger', body);
      operationalCache.invalidate(['alerts:']);
      return response.data;
    } catch (err: any) {
      const currentUser = authStore.getState().user;
      const driverId = String(currentUser?.id || currentUser?.userId || '');
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const status = Number(err?.response?.status ?? err?.status ?? 0);
      const isNetworkFailure = status === 0 && !err?.response;
      const isServerError = status >= 500;
      const isTransientFailure = isOffline || isNetworkFailure || isServerError;

      if (driverId && isTransientFailure) {
        offlineSOSQueue.enqueue({
          clientRequestId,
          driverId,
          payload: {
            ...body,
            userId: driverId,
            accuracy: null,
            capturedAt: new Date().toISOString(),
            locationStatus: payload.latitude != null && payload.longitude != null ? 'PRECISE' : 'UNAVAILABLE',
            createdAt: new Date().toISOString(),
          },
          createdAt: new Date().toISOString(),
          retryCount: 0,
          status: 'PENDING_SYNC',
        });
        return {
          success: true,
          queued: true,
          clientRequestId,
          message: 'SOS queued locally and will auto-sync when connectivity returns.',
        };
      }
      throw err;
    }
  },

  async triggerSOS(payload: {
    latitude?: number | null;
    longitude?: number | null;
    message?: string;
  }): Promise<any> {
    return this.triggerSos(payload);
  },

  connectAlertsWs(callbacks?: AlertWsCallbacks): () => void {
    if (typeof window === 'undefined') return () => {};

    if (callbacks) {
      alertSubscribers.add(callbacks);
      if (sharedAlertWs && sharedAlertWs.readyState === WebSocket.OPEN) {
        try {
          callbacks.onConnected?.();
        } catch {
          // ignore
        }
      }
    }

    ensureAlertsWsConnection();

    return () => {
      if (callbacks) {
        alertSubscribers.delete(callbacks);
      }
      if (alertSubscribers.size === 0) {
        if (alertReconnectTimer) {
          clearTimeout(alertReconnectTimer);
          alertReconnectTimer = null;
        }
        if (sharedAlertWs) {
          const wsToClose = sharedAlertWs;
          sharedAlertWs = null;
          try {
            if (wsToClose.readyState === WebSocket.OPEN) {
              wsToClose.close(1000, 'Normal Closure');
            } else if (wsToClose.readyState === WebSocket.CONNECTING) {
              // Wait for connection to open before closing, avoiding browser "closed before established" error
              wsToClose.onopen = () => {
                try {
                  wsToClose.close(1000, 'Normal Closure');
                } catch {
                  // ignore
                }
              };
              wsToClose.onerror = () => {};
              wsToClose.onclose = () => {};
            }
          } catch {
            // ignore
          }
        }
      }
    };
  },
};
