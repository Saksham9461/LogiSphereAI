// ==============================================================================
// LogiSphere AI — Offline SOS Background Sync Worker (Web)
// Symmetrical with App/src/services/sosSyncWorker.ts:
// - Retries on browser 'online', 'visibilitychange' (visible), auth login
// - Bounded 25-second interval ONLY while pending items exist for current driver
// - Removes item ONLY after backend confirmation
// ==============================================================================

import { apiClient } from './apiClient';
import { offlineSOSQueue } from './offlineSOSQueue';
import { authStore } from '../stores/authStore';

class SOSSyncWorkerService {
  private isProcessing = false;
  private isInitialized = false;
  private pollIntervalId: ReturnType<typeof setInterval> | null = null;
  private unsubscribeAuth: (() => void) | null = null;
  private unsubscribeQueue: (() => void) | null = null;

  private onOnline = () => {
    void this.syncPendingSOS('browser_online');
  };

  private onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void this.syncPendingSOS('visibility_visible');
    }
  };

  public init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.onOnline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    this.unsubscribeQueue = offlineSOSQueue.subscribeQueue((queue) => {
      const currentUser = authStore.getState().user;
      const currentDriverId = currentUser?.id || currentUser?.userId;
      const driverItems = currentDriverId
        ? queue.filter((i) => String(i.driverId).toLowerCase() === String(currentDriverId).toLowerCase())
        : [];

      if (driverItems.length > 0) {
        this.ensurePolling();
      } else {
        this.stopPolling();
      }
    });

    let prevUserId: string | undefined = authStore.getState().user?.id || authStore.getState().user?.userId;
    this.unsubscribeAuth = authStore.subscribe((state) => {
      const currentId = state.user?.id || state.user?.userId;
      if (state.authStatus === 'authenticated' && currentId && currentId !== prevUserId) {
        prevUserId = currentId;
        void this.syncPendingSOS('auth_resumed');
      } else if (!state.user) {
        prevUserId = undefined;
        this.stopPolling();
      }
    });

    void this.syncPendingSOS('init');
  }

  public stop(): void {
    this.stopPolling();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onOnline);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.unsubscribeAuth?.();
    this.unsubscribeQueue?.();
    this.unsubscribeAuth = null;
    this.unsubscribeQueue = null;
    this.isInitialized = false;
  }

  private ensurePolling(): void {
    if (this.pollIntervalId) return;
    this.pollIntervalId = setInterval(() => {
      void this.syncPendingSOS('timer_tick');
    }, 25000);
  }

  private stopPolling(): void {
    if (this.pollIntervalId) {
      clearInterval(this.pollIntervalId);
      this.pollIntervalId = null;
    }
  }

  public async syncPendingSOS(_trigger: string): Promise<void> {
    if (this.isProcessing) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const authState = authStore.getState();
    if (authState.authStatus !== 'authenticated' || !authState.user) return;

    const driverId = String(authState.user.id || authState.user.userId || '');
    if (!driverId) return;

    const pendingItems = offlineSOSQueue.getDriverQueue(driverId);
    if (pendingItems.length === 0) {
      this.stopPolling();
      return;
    }

    this.isProcessing = true;
    try {
      for (const item of pendingItems) {
        offlineSOSQueue.updateQueueItem(item.clientRequestId, {
          status: 'SYNCING',
          lastAttemptAt: new Date().toISOString(),
        });

        try {
          const response = await apiClient.post('/api/sos/trigger', item.payload);
          const data = response.data;
          if (data?.success !== false) {
            offlineSOSQueue.dequeue(item.clientRequestId);
          } else {
            offlineSOSQueue.updateQueueItem(item.clientRequestId, {
              status: 'PENDING_SYNC',
              retryCount: item.retryCount + 1,
              lastError: data?.message || 'Server rejected SOS payload',
            });
          }
        } catch (err: any) {
          offlineSOSQueue.updateQueueItem(item.clientRequestId, {
            status: 'PENDING_SYNC',
            retryCount: item.retryCount + 1,
            lastError: err?.message || 'Network error',
          });
        }
      }
    } finally {
      this.isProcessing = false;
      if (offlineSOSQueue.getDriverQueue(driverId).length === 0) {
        this.stopPolling();
      }
    }
  }
}

export const sosSyncWorker = new SOSSyncWorkerService();
